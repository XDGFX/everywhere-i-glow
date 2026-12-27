import { africa } from "./africa";
import { americas } from "./americas";
import { asia } from "./asia";
import { europe } from "./europe";
import { oceania } from "./oceania";

/** The sky's top and bottom colours, then the scene. The window shows x from -52 to 52 and y from -72 to 72, under a round top. */
export type Scene = [top: string, foot: string, scene: string];

export const SCENES: Record<string, Scene> = { ...africa, ...americas, ...asia, ...europe, ...oceania };
