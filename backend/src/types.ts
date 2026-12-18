export type Role = 'company_admin' | 'finance_manager' | 'accountant' | 'employee' | 'auditor';

export interface AuthContext {
  userId: string;
  email: string;
  companyId: string;
  companyName: string;
  companyCurrency: string;
  companyIsDemo: boolean;
  companyOnboardingStatus: string;
  role: Role;
  fullName: string;
  permissionKeys: string[]; // "module:action"
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

export {};
