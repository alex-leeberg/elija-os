import type { EnergyStepV2 } from "@elija-os/core/energy/energyModelV2";

import waveRegulates from "@/assets/tide-levels/01-reguliert-laedt-auf.jpeg.asset.json";
import waveCarries from "@/assets/tide-levels/02-traegt.jpeg.asset.json";
import waveDemands from "@/assets/tide-levels/03-fordert.jpeg.asset.json";
import waveDemandsHigh from "@/assets/tide-levels/04-fordert-stark.jpeg.asset.json";
import waveFloods from "@/assets/tide-levels/05-ueberfordert.jpeg.asset.json";

export type EnergyWaveVisual = {
  imageUrl: string;
  surfaceClass: string;
  accentClass: string;
};

/** One visual vocabulary for the five energy levels across editor and article. */
export const ENERGY_WAVE_VISUAL: Record<EnergyStepV2, EnergyWaveVisual> = {
  charge2: {
    imageUrl: waveRegulates.url,
    surfaceClass: "bg-energy-wave-charge2 border-energy-wave-charge2-line",
    accentClass: "text-energy-wave-charge2-ink",
  },
  charge1: {
    imageUrl: waveCarries.url,
    surfaceClass: "bg-energy-wave-charge1 border-energy-wave-charge1-line",
    accentClass: "text-energy-wave-charge1-ink",
  },
  neutral: {
    imageUrl: waveDemands.url,
    surfaceClass: "bg-energy-wave-neutral border-energy-wave-neutral-line",
    accentClass: "text-energy-wave-neutral-ink",
  },
  drain1: {
    imageUrl: waveDemandsHigh.url,
    surfaceClass: "bg-energy-wave-drain1 border-energy-wave-drain1-line",
    accentClass: "text-energy-wave-drain1-ink",
  },
  drain2: {
    imageUrl: waveFloods.url,
    surfaceClass: "bg-energy-wave-drain2 border-energy-wave-drain2-line",
    accentClass: "text-energy-wave-drain2-ink",
  },
};