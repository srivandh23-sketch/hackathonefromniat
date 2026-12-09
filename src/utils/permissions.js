/**
 * Prototype RBAC Matrix for RLS WORKERS.
 * Note: Frontend role switching is for demonstration only; real security is enforced
 * server-side via Firebase Auth custom claims + firestore.rules.
 */
export const ROLES = ['Public', 'Volunteer', 'Supplier', 'Coordinator', 'Admin'];

export const PERMISSIONS = {
  viewPublicDashboard: ['Public', 'Volunteer', 'Supplier', 'Coordinator', 'Admin'],
  submitRequest: ['Public', 'Volunteer', 'Supplier', 'Coordinator', 'Admin'],
  submitCommunityReport: ['Public', 'Volunteer', 'Supplier', 'Coordinator', 'Admin'],
  flagListing: ['Public', 'Volunteer', 'Supplier', 'Coordinator', 'Admin'],
  runOrchestration: ['Coordinator', 'Admin'],
  proposeOrder: ['Coordinator', 'Admin'],
  confirmOrder: ['Coordinator', 'Admin'],
  rejectOrder: ['Coordinator', 'Admin'],
  acceptDeclineOrder: ['Volunteer', 'Admin'],
  updateDeliveryTransit: ['Volunteer', 'Coordinator', 'Admin'],
  volunteerGpsOptIn: ['Volunteer', 'Admin'],
  updateVolunteerProfile: ['Volunteer', 'Coordinator', 'Admin'],
  placeHazard: ['Coordinator', 'Admin'],
  manageCentres: ['Coordinator', 'Admin'],
  manageSupplies: ['Supplier', 'Coordinator', 'Admin'],
  verifyCommunityReport: ['Coordinator', 'Admin'],
  manageSystemConfig: ['Admin']
};

export function hasPermission(role, action) {
  const allowed = PERMISSIONS[action];
  if (!allowed) return false;
  return allowed.includes(role);
}
