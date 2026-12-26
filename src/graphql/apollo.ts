import { ApolloServer } from "@apollo/server";

import { typeDefs } from "./schema.js";
import { resolvers } from "./resolvers.js";
import type { GraphQLContext } from "./context.js";

const apolloServer = new ApolloServer<GraphQLContext>({
  typeDefs,
  resolvers,

  formatError: (formattedError) => {
    const code =
      typeof formattedError.extensions?.code === "string"
        ? formattedError.extensions.code
        : "INTERNAL_SERVER_ERROR";

    const isInternalError = code === "INTERNAL_SERVER_ERROR";

    return {
      message: isInternalError
        ? "Internal server error"
        : formattedError.message,
      ...(formattedError.locations && {
        locations: formattedError.locations,
      }),
      ...(formattedError.path && {
        path: formattedError.path,
      }),
      extensions: {
        code,
        ...(code === "BAD_USER_INPUT" &&
          formattedError.extensions?.details !== undefined && {
            details: formattedError.extensions.details,
          }),
      },
    };
  },
});

export default apolloServer;
