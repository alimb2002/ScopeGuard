import { GraphQLError } from "graphql";

export function createGraphQLError(
  message: string,
  code: string,
  details?: unknown,
) {
  return new GraphQLError(message, {
    extensions: {
      code,
      ...(details !== undefined && { details }),
    },
  });
}
