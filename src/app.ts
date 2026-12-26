import express, { Router } from "express";
import prisma from "./lib/prisma.js";
import authRouter from "./routes/auth.routes.js";
import organizationRouter from "./routes/organization.routes.js";
import projectRouter from "./routes/project.routes.js";
import { authenticate } from "./middleware/auth.middleware.js";
import { errorHandler } from "./middleware/error.middleware.js";

import { createLoaders } from "./graphql/loaders.js";
import swaggerUi from "swagger-ui-express";
import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { resolve } from "node:path";

import { expressMiddleware } from "@as-integrations/express5";
import apolloServer from "./graphql/apollo.js";

const openapiDocument = parse(
  readFileSync(resolve(process.cwd(), "docs/openapi.yaml"), "utf8"),
);

const app = express();

const graphqlRouter = Router();

app.use(express.json());

app.use("/graphql", graphqlRouter);

app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(openapiDocument));

app.get("/health", (_req, res) => {
  res.json({
    status: "ok",
    message: "ScopeGuard API is running",
  });
});

app.get("/db-health", async (_req, res) => {
  await prisma.$connect();

  res.json({
    status: "ok",
    message: "ScopeGuard database connection successful",
  });
});

app.use("/auth", authRouter);
app.use("/organizations", organizationRouter);
app.use("/organizations/:organizationId/projects", projectRouter);

app.get("/me", authenticate, (req, res) => {
  res.json({
    message: "You are authenticated",
    user: req.user,
  });
});

export function mountGraphQL() {
  graphqlRouter.use(authenticate);

  graphqlRouter.use(
    expressMiddleware(apolloServer, {
      context: async ({ req }) => ({
        req,
        loaders: createLoaders(),
      }),
    }),
  );
}

// Central error handler — must remain after all routes.
app.use(errorHandler);

export default app;
