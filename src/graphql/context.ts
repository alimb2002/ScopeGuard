import type { Request } from "express";
import type { createLoaders } from "./loaders.js";

export interface GraphQLContext {
  req: Request;
  loaders: ReturnType<typeof createLoaders>;
}
