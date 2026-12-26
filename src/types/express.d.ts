declare global {
  namespace Express {
    interface Request {
      userId?: string;

      user?: {
        id: string;
        name: string;
        email: string;
        memberships: {
          id: string;
          role: string;
          organization: {
            id: string;
            name: string;
          };
        }[];
      };

      membership?: {
        id: string;
        userId: string;
        organizationId: string;
        role: string;
        joinedAt: Date;
        organization: {
          id: string;
          name: string;
        };
      };
    }
  }
}

export {};
