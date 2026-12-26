import type { Request } from "express";

export function getOrganizationMembership(
  user: Request["user"],
  organizationId: string,
) {
  return user?.memberships.find(
    (item) => item.organization.id === organizationId,
  );
}

export function hasOrganizationAccess(
  user: Request["user"],
  organizationId: string,
): boolean {
  return Boolean(getOrganizationMembership(user, organizationId));
}
