/** Bear-theme illustration (pure white, official Bären style prompt) printed beside each PDF nugget, by nugget id. */
import b1 from "@/assets/science/bears/01-monotropism.jpg";
import b2 from "@/assets/science/bears/02-processing-time.jpg";
import b3 from "@/assets/science/bears/03-gaba-brake.jpg";
import b4 from "@/assets/science/bears/04-sensory-filter.jpg";
import b5 from "@/assets/science/bears/05-meltdown.jpg";
import b6 from "@/assets/science/bears/06-interoception.jpg";
import b7 from "@/assets/science/bears/07-afterglow.jpg";
import b8 from "@/assets/science/bears/08-demand-avoidance.jpg";
import b9 from "@/assets/science/bears/09-arfid.jpg";
import b10 from "@/assets/science/bears/10-predictability.jpg";
import b11 from "@/assets/science/bears/11-burnout.jpg";
import b12 from "@/assets/science/bears/12-executive-function.jpg";

import b13 from "@/assets/science/bears/13-sensory-calm.jpg";
import b14 from "@/assets/science/bears/14-sleep-night.jpg";
import b15 from "@/assets/science/bears/15-recharge.jpg";
import b16 from "@/assets/science/bears/16-shared-understanding.jpg";
import b17 from "@/assets/science/bears/17-small-steps.jpg";
import b18 from "@/assets/science/bears/18-app-phone-tablet.jpg";
import b19 from "@/assets/science/bears/19-app-talker.jpg";
import b20 from "@/assets/science/bears/20-app-wish-hourglass.jpg";
import b21 from "@/assets/science/bears/21-app-offline-car.jpg";
import b22 from "@/assets/science/bears/22-app-night-mode.jpg";
export const NUGGET_IMAGES: Record<number, string> = { 1: b1, 2: b2, 3: b3, 4: b4, 5: b5, 6: b6, 7: b7, 8: b8, 9: b9, 10: b10, 11: b11, 12: b12 };

/** All bear illustrations 01–22 (01–12 = first fridge cards, 13–22 = cluster + Elija OS motifs). */
export const BEAR_ART: Record<number, string> = { ...NUGGET_IMAGES, 13: b13, 14: b14, 15: b15, 16: b16, 17: b17, 18: b18, 19: b19, 20: b20, 21: b21, 22: b22 };
