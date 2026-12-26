import DataLoader from "dataloader";
import prisma from "../lib/prisma.js";

export function createLoaders() {
  return {
    membershipLoader: new DataLoader(
      async (membershipIds: readonly string[]) => {
        const memberships = await prisma.membership.findMany({
          where: {
            id: {
              in: [...membershipIds],
            },
          },
        });

        const membershipMap = new Map(
          memberships.map((membership) => [membership.id, membership]),
        );

        return membershipIds.map((id) => membershipMap.get(id) ?? null);
      },
    ),

    userLoader: new DataLoader(async (userIds: readonly string[]) => {
      const users = await prisma.user.findMany({
        where: {
          id: {
            in: [...userIds],
          },
        },
        select: {
          id: true,
          name: true,
          email: true,
        },
      });

      const userMap = new Map(users.map((user) => [user.id, user]));

      return userIds.map((id) => userMap.get(id) ?? null);
    }),
  };
}
