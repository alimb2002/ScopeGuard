export const typeDefs = `#graphql
  enum ProjectStatus {
    PLANNING
    ACTIVE
    ON_HOLD
    COMPLETED
    CANCELLED
  }

  enum ProjectSortField {
    CREATED_AT
    NAME
    BUDGET
  }

  enum SortDirection {
    ASC
    DESC
  }

  input ProjectFilterInput {
    status: ProjectStatus
  }

  type Project {
    id: ID!
    name: String!
    description: String
    status: ProjectStatus!
    budget: String
    assignments: [ProjectAssignment!]!
  }

  type ProjectAssignment {
    id: ID!
    membership: Membership!
  }

  type Organization {
    id: ID!
    name: String!
  }

  type Membership {
    id: ID!
    role: String!
    organization: Organization!
    user: User!
  }

  type User {
    id: ID!
    name: String!
    email: String!
    memberships: [Membership!]!
  }

  input CreateProjectInput {
    name: String!
    description: String
    budget: String
  }

  input UpdateProjectInput {
    name: String
    description: String
    budget: String
    status: ProjectStatus
    startDate: String
    dueDate: String
  }

  type PaginatedProjects {
    projects: [Project!]!
    totalCount: Int!
    page: Int!
    limit: Int!
    totalPages: Int!
  }

  type Query {
    hello: String!
    me: User!
    project(organizationId: ID!, projectId: ID!): Project
    projects(
      organizationId: ID!
      page: Int = 1
      limit: Int = 10
      filter: ProjectFilterInput
      sortBy: ProjectSortField = CREATED_AT
      sortDirection: SortDirection = DESC
    ): PaginatedProjects!
  }

  type ProjectAssignmentResult {
    success: Boolean!
    project: Project!
  }

  type ProjectAssignmentMutationResult {
    success: Boolean!
    project: Project!
  }

  type Mutation {
    createProject(
      organizationId: ID!
      input: CreateProjectInput!
    ): Project!

    updateProject(
      organizationId: ID!
      projectId: ID!
      input: UpdateProjectInput!
    ): Project!

    deleteProject(
      organizationId: ID!
      projectId: ID!
    ): Boolean!

    assignProjectMember(
      organizationId: ID!
      projectId: ID!
      membershipId: ID!
    ): ProjectAssignmentMutationResult!

    removeProjectMember(
      organizationId: ID!
      projectId: ID!
      membershipId: ID!
    ): ProjectAssignmentMutationResult!
  }
`;
