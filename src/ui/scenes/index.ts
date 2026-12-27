import { africa } from "./africa";
import { americas } from "./americas";
import { asia } from "./asia";
import { europe } from "./europe";
import { oceania } from "./oceania";

/**
 * The sky's top and bottom colours, then the scene. The window shows x from -52 to 52 and y from -72 to 72, under a round top.
 * Stickers are seen small, so things either overlap plainly or stand 4 or more apart, from each other and from the frame,
 * and nothing cream meets the cream frame. Animals are cut in straight, folded shapes.
 */
export type Scene = [top: string, foot: string, scene: string];

export const SCENES: Record<string, Scene> = { ...africa, ...americas, ...asia, ...europe, ...oceania };
