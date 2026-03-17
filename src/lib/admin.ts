// Admin access is hardcoded — only this email can access admin features.
// Cannot be changed via the database or API.
export const ADMIN_EMAIL = "mejia.michael05@gmail.com";

export function isAdmin(email: string | null | undefined): boolean {
  return email === ADMIN_EMAIL;
}
