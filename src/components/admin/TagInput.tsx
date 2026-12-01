import { X } from "lucide-react";
import { useMemo, useRef, useState } from "react";

import { cn } from "@/lib/utils";

export type TagInputProps = {
  value: string[];
  onChange: (tags: string[]) => void;
  suggestions?: string[];
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
};

function normalize(raw: string) {
  return raw.trim().toLowerCase();
}

export function TagInput({
  value,
  onChange,
  suggestions = [],
  placeholder = "Add tag…",
  className,
  ariaLabel = "Tags",
}: TagInputProps) {
  const [draft, setDraft] = useState("");
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const filteredSuggestions = useMemo(() => {
    const q = normalize(draft);
    const selected = new Set(value);
    return suggestions
      .filter((tag) => !selected.has(tag) && (!q || tag.includes(q)))
      .slice(0, 8);
  }, [draft, suggestions, value]);

  function commit(rawTag: string) {
    const tag = normalize(rawTag);
    if (!tag) return;
    if (value.includes(tag)) {
      setDraft("");
      return;
    }
    onChange([...value, tag]);
    setDraft("");
  }

  function remove(tag: string) {
    onChange(value.filter((t) => t !== tag));
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === "," || event.key === "Tab") {
      if (draft.trim()) {
        event.preventDefault();
        commit(draft);
      }
    } else if (event.key === "Backspace" && !draft && value.length > 0) {
      remove(value[value.length - 1]);
    }
  }

  return (
    <div className={cn("relative", className)}>
      <div
        className="flex min-h-12 flex-wrap items-center gap-1.5 rounded-2xl border border-border bg-background px-3 py-2 focus-within:border-primary"
        onClick={() => inputRef.current?.focus()}
      >
        {value.map((tag) => (
          <span
            key={tag}
            className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-sm font-semibold text-secondary-foreground"
          >
            {tag}
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                remove(tag);
              }}
              className="rounded-full p-0.5 hover:bg-background/60"
              aria-label={`Remove tag ${tag}`}
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        <input
          ref={inputRef}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 120)}
          placeholder={value.length === 0 ? placeholder : ""}
          aria-label={ariaLabel}
          className="min-w-[8ch] flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
        />
      </div>
      {open && filteredSuggestions.length > 0 ? (
        <div className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-xl border border-border bg-popover p-1 shadow-md">
          {filteredSuggestions.map((tag) => (
            <button
              key={tag}
              type="button"
              onMouseDown={(event) => {
                event.preventDefault();
                commit(tag);
              }}
              className="flex w-full items-center rounded-lg px-3 py-2 text-left text-sm text-popover-foreground hover:bg-accent hover:text-accent-foreground"
            >
              {tag}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
