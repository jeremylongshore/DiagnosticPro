import type { samples } from "./samples";

/** One part of a machine picture. Positions are percentages of the picture. */
export interface Part {
  name: string;
  x: number;
  y: number;
  /** Outline used to lift the part out of the picture. */
  outline: string;
  /** The problem in the customer's words. The form receives exactly this. */
  problem: string;
  /** What to ask the shop for first. */
  ask: string;
  /** The problem is a shop's quote, so the form opens as a second opinion. */
  quote?: boolean;
}

export interface Machine {
  image: string;
  phoneImage?: string;
  size: [number, number];
  alt: string;
  kinds: string;
  headline: [string, string];
  sample: (typeof samples)[number]["slug"];
  parts: Part[];
}

const starter: Machine = {
  image: "/assets/starter.webp",
  phoneImage: "/assets/starter-900.webp",
  size: [1536, 1024],
  alt: "Exploded illustration of a starter motor",
  kinds: "Cars, trucks, boats, HVAC & more",
  headline: ["Diagnose a problem", "or get a second opinion."],
  sample: "semi",
  parts: [
    {
      name: "Solenoid", x: 41, y: 13,
      outline: "19% 27%, 24% 8%, 33% 6%, 50% 0%, 62% 1%, 62% 20%, 52% 27%, 37% 35%, 30.5% 40%, 29.5% 49%, 23% 49%",
      problem: "I hear one click, but the engine doesn’t turn over.",
      ask: "Ask for a battery load test and a cable voltage drop test. A click alone doesn’t prove the starter is bad.",
    },
    {
      name: "Motor", x: 80, y: 35,
      outline: "57% 24%, 60% 20.5%, 80% 13%, 86% 17%, 89.7% 25%, 91% 34%, 89.5% 44%, 72% 62%, 64% 59%, 64.5% 52%, 64% 38%, 58% 33%",
      problem: "The engine turns over slowly, then stops.",
      ask: "Ask for the battery test result and the starter’s current draw before you pay for a starter.",
    },
    {
      name: "Drive gear", x: 16, y: 75,
      outline: "0% 74%, 8% 55%, 14% 37%, 21% 36%, 30% 65%, 31% 95%, 26% 100%, 14% 90%, 3% 85%",
      problem: "The starter spins or grinds, but the engine doesn’t turn over.",
      ask: "Ask them to inspect the ring gear teeth as well as the starter’s drive gear.",
    },
  ],
};

const machines: Record<string, Machine> = {
  marine: {
    image: "/assets/outboard.webp",
    size: [627, 627],
    alt: "Illustration of an outboard motor",
    kinds: "Outboards, inboards & sterndrives",
    headline: ["Get a second opinion", "on your boat repair."],
    sample: "outboard",
    parts: [
      {
        name: "Powerhead", x: 48, y: 19,
        outline: "28% 30%, 31% 6%, 45% 0%, 72% 1%, 77% 12%, 74% 32%, 60% 34%, 30% 34%",
        problem: "The shop says my outboard needs a new powerhead.",
        ask: "Ask for the compression reading of every cylinder, in writing, before you approve it.",
        quote: true,
      },
      {
        name: "Cooling water intake", x: 50, y: 72,
        outline: "40% 62%, 60% 62%, 74% 67%, 73% 69.5%, 59% 69.5%, 60% 80%, 57% 82%, 58.5% 95.5%, 56% 95%, 41.5% 82.5%, 42% 79%, 41% 64%",
        problem: "The overheat alarm goes off at cruising speed.",
        ask: "Ask them to check the water intake screens and water pump before anything bigger.",
      },
      {
        name: "Propeller", x: 65, y: 81,
        outline: "59% 78%, 61% 71%, 75% 68%, 76% 94%, 61% 95%, 59% 85%",
        problem: "The engine revs up, but the boat doesn’t speed up.",
        ask: "Ask them to check whether the propeller hub is slipping.",
      },
    ],
  },
  "semi-trucks": {
    image: "/assets/dpf.webp",
    size: [627, 627],
    alt: "Cutaway illustration of a diesel particulate filter",
    kinds: "Semis, day cabs & sleepers",
    headline: ["Get a second opinion", "on your truck repair."],
    sample: "semi",
    parts: [
      {
        name: "Filter", x: 57, y: 47,
        outline: "37% 36%, 66% 21%, 73% 27%, 76% 42%, 75% 47%, 46% 60%, 42% 57%",
        problem: "The shop says my truck needs a new diesel particulate filter (DPF).",
        ask: "Ask for the soot and ash readings, and what made the filter plug up.",
        quote: true,
      },
      {
        name: "Sensor", x: 33, y: 25,
        outline: "27% 32%, 29% 10%, 40% 6%, 58% 10%, 58% 18%, 38% 20%, 37% 33%",
        problem: "The soot light keeps coming back.",
        ask: "Ask them to check the DPF pressure sensor, its tubes and its ports before replacing the filter.",
      },
      {
        name: "Exhaust inlet", x: 12, y: 68,
        outline: "0% 57%, 4% 55%, 14% 57%, 14% 48%, 20% 38%, 26% 38%, 36% 46%, 41% 58%, 42% 77%, 36% 79.5%, 26% 77%, 25% 83%, 21% 84.5%, 13% 81%, 5% 72%",
        problem: "The truck loses power on long grades.",
        ask: "Ask for a leak check of the charge air cooler and its pipes.",
      },
    ],
  },
  hvac: {
    image: "/assets/condenser.webp",
    size: [627, 627],
    alt: "Cutaway illustration of a central air conditioner’s outdoor unit",
    kinds: "Central AC, heat pumps & furnaces",
    headline: ["Get a second opinion", "on your AC repair."],
    sample: "hvac",
    parts: [
      {
        name: "Fan", x: 49, y: 13,
        outline: "82% 14.5%, 80% 18.2%, 75% 21.6%, 68% 24.2%, 59% 25.9%, 50% 26.5%, 40% 25.9%, 31% 24.2%, 24% 21.6%, 19% 18.2%, 18% 14.5%, 19% 10.8%, 24% 7.4%, 31% 4.8%, 40% 3.1%, 49% 2.5%, 59% 3.1%, 68% 4.8%, 75% 7.4%, 80% 10.8%",
        problem: "The outdoor fan doesn’t spin.",
        ask: "Leave the unit off. Ask them to test the capacitor and the fan motor.",
      },
      {
        name: "Coil", x: 41, y: 56,
        outline: "13% 24%, 52% 31%, 51% 86%, 14% 73%",
        problem: "It runs, but the house doesn’t get cool.",
        ask: "Ask whether the outdoor coil is dirty, and for the pressure and temperature readings.",
      },
      {
        name: "Refrigerant lines", x: 73, y: 45,
        outline: "67% 30%, 84% 25%, 84% 78%, 67% 83%",
        problem: "The company says it’s low on refrigerant.",
        ask: "Ask them to find the leak before you pay for a refill.",
        quote: true,
      },
    ],
  },
};

export const machineFor = (equipmentType?: string) => machines[equipmentType ?? ""] ?? starter;
