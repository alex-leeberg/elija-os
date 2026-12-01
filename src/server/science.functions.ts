import { createServerFn } from "@tanstack/react-start";
export const fetchScienceHubFn = createServerFn({ method: "POST" }).handler(async () => ({ studies: [] }));
