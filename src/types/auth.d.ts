import "next-auth";
import "next-auth/jwt";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      employeeId: string;
      username: string;
      email: string;
      role: "super_admin" | "admin" | "employee";
      roleId?: string;
      department?: string;
      firstName: string;
      lastName: string;
      isActive: boolean;
      mustChangePassword?: boolean;
    };
  }

  interface User {
    id: string;
    employeeId: string;
    username: string;
    email: string;
    role: string;
    roleId?: string;
    department?: string;
    firstName: string;
    lastName: string;
    isActive: boolean;
    mustChangePassword?: boolean;
    rememberMe?: boolean;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string;
    role?: string;
    roleId?: string;
    employeeId?: string;
    username?: string;
    department?: string;
    firstName?: string;
    lastName?: string;
    isActive?: boolean;
    mustChangePassword?: boolean;
    sessionExp?: number;
    sessionExpired?: boolean;
  }
}
