export const permissions = {
  PROJECT_ASSIGN: "project.assign",
  PROJECT_READ: "project.read",
  PROJECT_CREATE: "project.create",
  PROJECT_UPDATE: "project.update",
  PROJECT_DELETE: "project.delete",

  MEMBER_READ: "member.read",
  MEMBER_INVITE: "member.invite",
  MEMBER_UPDATE_ROLE: "member.update_role",
  MEMBER_REMOVE: "member.remove",
} as const;

export type Permission = (typeof permissions)[keyof typeof permissions];
