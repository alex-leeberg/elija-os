/** Keyword → central-catalog icon name; first match wins. Used to pre-assign
 *  a focus symbol for activities; parents can change it in the editor. */
const RULES: ReadonlyArray<[RegExp, string]> = [
  [/^schule /, "book"],
  [/schwimm|pool|sup-am|strand|matsch/, "waves"],
  [/zahn|teeth|zaehne/, "sparkles"], [/haende|hands|wash-hands|seife/, "hand"], [/gesicht/, "droplets"],
  [/dusch/, "shower-head"], [/baden|bad$/, "bath"], [/haare-schneiden|naegel/, "scissors"], [/kaemmen/, "brush"],
  [/toilette|wickeln/, "toilet"], [/pflaster/, "bandage"], [/sonnencreme|eincremen/, "spray-can"], [/nase/, "wind"],
  [/zahnarzt|arzt|krankenhaus|kinderarzt/, "stethoscope"], [/augenarzt/, "eye"], [/fieber/, "thermometer"], [/medizin/, "pill"],
  [/physio|ergo|logo|kinderyoga|turnen/, "person-standing"], [/krank/, "bed"],
  [/pyjama|schlafanzug|bett-schlafen|schlafen|nachtlicht|vorlesen-am-abend|nacht/, "moon"], [/bett-machen|bett/, "bed"],
  [/aufstehen|wecker/, "alarm-clock"], [/anziehen|kleidung|jacke|muetze/, "shirt"], [/schuhe/, "footprints"],
  [/waesche/, "washing-machine"], [/staubsaug|aufraeum|wegraeum|ordnen|sortieren|abwisch/, "sparkles"],
  [/spuelmaschine|tisch-decken|tisch-abraeumen/, "utensils"], [/muell/, "trash-2"], [/pflanzen|garten|garden/, "sprout"],
  [/pizza/, "pizza"], [/backen|baecker/, "chef-hat"], [/kochen/, "cooking-pot"], [/eis-essen/, "ice-cream-cone"],
  [/fruhstuck|fruehstueck/, "croissant"], [/brotdose/, "sandwich"], [/trink|drink|wasser-spielen/, "glass-water"],
  [/essen|food|mittag|abend|restaurant|picknick|caf|nahrung/, "utensils"], [/einkauf|supermarkt|geschaft/, "shopping-cart"],
  [/kleidung-kaufen|spielzeugladen|flohmarkt/, "store"], [/post/, "mail"],
  [/schule|hort|morgenkreis|sportunterricht|schulhof|elterngespraech/, "school"], [/schultasche/, "backpack"],
  [/hausaufgab/, "notebook-pen"], [/rechnen|einmaleins/, "calculator"], [/englisch/, "languages"], [/diktat|schreib|stifte/, "pencil"],
  [/bibliothek|buch|lesen|hoerspiel/, "book-open"], [/experiment/, "flask-conical"], [/lernspiel|lernpause|lernen/, "graduation-cap"],
  [/fahrrad|inliner|roller/, "bike"], [/bus/, "bus"],
  [/zug|eisenbahn/, "train-front"], [/u-bahn/, "tram-front"], [/flugzeug|urlaub/, "plane"], [/tanken/, "fuel"],
  [/auto|car-ride|hot-wheels/, "car"], [/spaziergang|schulweg|waldspazier/, "footprints"], [/wald|blaetter/, "trees"],
  [/schlitten/, "mountain-snow"], [/klettern|kletterpark/, "mountain"], [/fussball/, "goal"], [/ball|bowling|minigolf/, "volleyball"],
  [/judo|training|seilspringen|trampolin|hupfburg/, "dumbbell"], [/schaukel|haengematte/, "rocking-chair"],
  [/spielplatz|rutschen|sandkasten|kinetic|baelle/, "shovel"], [/zoo|tierpark|aquarium/, "paw-print"],
  [/hund/, "dog"], [/tiere|bauernhof/, "tractor"], [/kaefer/, "bug"],
  [/kino|film|fernsehen|theater|zirkus/, "clapperboard"], [/ipad|tablet|bildschirm/, "tablet"], [/videospiel/, "gamepad-2"],
  [/video|telefon/, "phone"], [/musik|music|singen|tanzen/, "music"], [/gitarre/, "guitar"], [/trommel/, "drum"], [/klavier/, "piano"],
  [/kopfhoerer/, "headphones"], [/puzzle/, "puzzle"], [/lego|playmobil|bauen|hoehle/, "blocks"], [/brettspiel|kartenspiel/, "dices"],
  [/mal|kreide|ausmalen/, "palette"], [/basteln|kleben|buegelperlen|naehen|knete|kuerbis/, "scissors"], [/seifenblasen/, "sparkles"],
  [/verkleiden/, "drama"], [/geburtstag|party|kirmes|freizeitpark|weihnacht/, "party-popper"], [/geschenk/, "gift"],
  [/burg|museum/, "castle"], [/hotel/, "hotel"], [/ausflug|stadt/, "map"],
  [/kuschel|massage/, "heart"], [/gewichtsdecke|ruhige|safe-space|tief-atmen|knautsch/, "shield"], [/warten|pause/, "hourglass"],
  [/entschuldigen|teilen|verabschieden/, "handshake"], [/freund|besuch|babysitter|oma|spielgruppe|gemeinsam|familien|baba|sara|mary|nachbarn|abholen|tag-besprechen/, "users"],
  [/fotos/, "image"], [/verstecken|fangen|spiel/, "puzzle"], [/wage/, "heart-pulse"],
];
export function suggestFocusIcon(conceptKey: string, label: string): string {
  const hay = `${conceptKey} ${label}`.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss");
  for (const [re, icon] of RULES) if (re.test(hay)) return icon;
  return "message-circle";
}
