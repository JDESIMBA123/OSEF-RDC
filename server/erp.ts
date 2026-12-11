/**
 * Phase 2 Institutional ERP Architecture Scaffold
 * Prepared for future integration without rebuilding the public website or back-office core:
 * - Personnel & Staff Profiles
 * - Organizational Chart
 * - Meetings & Institutional Calendar
 * - Team Planning & Task Tracking
 * - Monthly & Quarterly Reporting
 * - Project Monitoring & Internal Document Management
 */

export interface ErpModuleDescriptor {
  id: string;
  title: string;
  tableName: string;
  status: 'planned_phase_2';
  description: string;
  requiredRoles: Array<'super_admin' | 'admin'>;
}

export const ERP_PHASE2_BLUEPRINT: ErpModuleDescriptor[] = [
  {
    id: 'erp-staff',
    title: 'Gestion du personnel & fiches des agents',
    tableName: 'erp_staff_profiles',
    status: 'planned_phase_2',
    description:
      'Dossiers administratifs des agents, contrats, affectations Sud-Kivu / Nord-Kivu et compétences.',
    requiredRoles: ['super_admin', 'admin'],
  },
  {
    id: 'erp-orgchart',
    title: 'Organigramme institutionnel',
    tableName: 'erp_org_units',
    status: 'planned_phase_2',
    description:
      'Hiérarchie décisionnelle rattachée à la Direction Exécutive et aux coordinations provinciales.',
    requiredRoles: ['super_admin', 'admin'],
  },
  {
    id: 'erp-calendar',
    title: 'Réunions, calendrier & planification des équipes',
    tableName: 'erp_meetings_schedules',
    status: 'planned_phase_2',
    description:
      'Planification des missions de terrain, réunions de coordination et disponibilités des équipes.',
    requiredRoles: ['super_admin', 'admin'],
  },
  {
    id: 'erp-tasks',
    title: 'Gestion des tâches & suivi des projets',
    tableName: 'erp_project_tasks',
    status: 'planned_phase_2',
    description:
      'Jalons opérationnels reliés directement aux projets publics publiés dans la table projects.',
    requiredRoles: ['super_admin', 'admin'],
  },
  {
    id: 'erp-reports',
    title: 'Rapports mensuels, trimestriels & GED interne',
    tableName: 'erp_internal_reports',
    status: 'planned_phase_2',
    description:
      'Dépôt sécurisé et validation des rapports périodiques et archives confidentielles internes.',
    requiredRoles: ['super_admin', 'admin'],
  },
];
