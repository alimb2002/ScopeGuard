import app, { mountGraphQL } from "./app.js";
import apolloServer from "./graphql/apollo.js";

const PORT = 4000;

async function startServer() {
  await apolloServer.start();

  mountGraphQL();

  app.listen(PORT, () => {
    console.log(`ScopeGuard API running on http://localhost:${PORT}`);
    console.log(`GraphQL available at http://localhost:${PORT}/graphql`);
  });
}

startServer().catch((error) => {
  console.error("Failed to start ScopeGuard API:", error);
  process.exit(1);
});
