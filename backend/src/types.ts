export interface AuthUser {
  id: number;
  orgId: number;
  departmentId: number | null;
  role: string;
  email: string;
  fullName: string;
}

export type Row = Record<string, any>;

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      tokenId?: string;
      document?: Row;
    }
  }
}
