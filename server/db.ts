import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  ActivityLogEntry,
  AdminDashboardStats,
  AdminUserPublic,
  ArticleItem,
  CategoryItem,
  ContactMessage,
  DocumentItem,
  GalleryItem,
  InstitutionalSection,
  InterventionDomain,
  NewsletterCampaign,
  NewsletterSubscriber,
  OrganizationSocialAccountPublic,
  PartnerItem,
  ProjectItem,
  PublicSiteData,
  SiteSettings,
  SocialDispatchHistoryEntry,
  SocialPermissions,
  SocialPublishRequest,
  UserRole,
  ZoneLocality,
} from '../src/types/osef.ts';

export interface StoredAdminUser extends AdminUserPublic {
  passwordHash: string;
  sessionVersion?: number;
  resetTokenHash?: string;
  resetTokenExpiresAt?: number;
  inviteTokenHash?: string;
  inviteTokenExpiresAt?: number;
}

export interface StoredAdminSession {
  id: string;
  tokenHash: string;
  userId: string;
  email: string;
  role: UserRole;
  sessionVersion: number;
  createdAt: string;
  lastUsedAt: string;
}

export interface StoredUploadedFile {
  fileName: string;
  mimeType: string;
  base64: string;
  sizeBytes: number;
  uploadedAt: string;
}

export interface ServerIntegrations {
  fbPageId?: string;
  fbPageAccessToken?: string;
  linkedinOrgUrn?: string;
  linkedinAccessToken?: string;
  socialWebhookUrl?: string;
  socialWebhookSecret?: string;
  smtpHost?: string;
  smtpPort?: number;
  smtpSecure?: boolean;
  smtpUser?: string;
  smtpPass?: string;
  smtpFrom?: string;
  resendApiKey?: string;
}

export interface StoredOrganizationSocialAccount extends OrganizationSocialAccountPublic {
  accessToken?: string;
  apiKey?: string;
  apiSecret?: string;
  accessTokenSecret?: string;
  webhookSecret?: string;
}

export interface DatabaseState extends PublicSiteData {
  users: StoredAdminUser[];
  adminSessions?: StoredAdminSession[];
  uploadedFiles?: StoredUploadedFile[];
  messages: ContactMessage[];
  subscribers: NewsletterSubscriber[];
  newsletterCampaigns?: NewsletterCampaign[];
  serverIntegrations?: ServerIntegrations;
  socialAccounts?: StoredOrganizationSocialAccount[];
  socialPublishRequests?: SocialPublishRequest[];
  socialDispatchHistory?: SocialDispatchHistoryEntry[];
  activityLog: ActivityLogEntry[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'osef-db.json');

let supabaseClient: SupabaseClient | null = null;

export function getSupabaseAdminClient(): SupabaseClient | null {
  const url = process.env['SUPABASE_URL'];
  const serviceKey =
    process.env['SUPABASE_SERVICE_ROLE_KEY'] || process.env['SUPABASE_SECRET_KEY'];
  if (!url || !serviceKey) return null;
  if (!supabaseClient) {
    supabaseClient = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return supabaseClient;
}

export function isSafeUrl(value: string | undefined): boolean {
  if (!value || value.trim() === '') return true;
  const trimmed = value.trim();
  if (
    trimmed.startsWith('/src/assets/') ||
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('/uploads/')
  ) {
    return !trimmed.includes('..');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '')
    .slice(0, 80);
}

function createInitialState(): DatabaseState {
  const now = new Date().toISOString();

  const settings: SiteSettings = {
    orgName: 'Observatoire de la Situation des Enfants et des Femmes',
    acronym: 'OSEF-RDC',
    slogan: 'Protéger – Défendre – Accompagner',
    foundedDate: '15 août 2018',
    headquarters: 'Uvira, Commune de Mulongwe, Quartier Kakombe, Avenue Reboisement (Sud-Kivu, RDC)',
    executiveDirector: 'Mme KAJURU KASISI Alice',
    email: 'osefbukavu.rdc18@gmail.com',
    phone: '+243 999 864 008 · +243 812 233 827',
    interventionProvinces: 'Est de la RDC (Sud-Kivu et Nord-Kivu)',
    logoUrl: '/assets/aistudio/LOGO_2a70fda1.jpeg',
    heroTitle: 'Protéger – Défendre – Accompagner',
    heroSubtitle:
      "Observatoire de la Situation des Enfants et des Femmes (OSEF-RDC) — organisation créée le 15 août 2018 à Uvira (Sud-Kivu) œuvrant pour la protection des enfants, l'autonomisation des femmes et l'accompagnement des communautés vulnérables dans l'Est de la RDC.",
    seoTitle: 'OSEF-RDC — Observatoire de la Situation des Enfants et des Femmes',
    seoDescription:
      "Site officiel de l'Observatoire de la Situation des Enfants et des Femmes (OSEF-RDC), basé à Uvira et Bukavu (Sud-Kivu, RDC). Protéger – Défendre – Accompagner.",
    collaborationTitle: 'Agir ensemble pour la dignité des enfants et des femmes',
    collaborationText:
      "Institutions publiques, partenaires techniques et financiers, organisations de la société civile et acteurs humanitaires : collaborons pour renforcer l'impact durable au Sud-Kivu et au Nord-Kivu.",
    socialLinks: {
      facebook: 'https://www.facebook.com/profile.php?id=100084838514148',
      linkedin: '',
      twitter: 'https://x.com/OSEFRDC',
      whatsapp: 'https://whatsapp.com/channel/0029Vb7Ew6H47XeDSXaRLi2A',
    },
    donationInfo: {
      introText:
        "Votre soutien contribue directement à la protection des enfants, à l'autonomisation des femmes et à l'accompagnement des communautés vulnérables au Sud-Kivu et au Nord-Kivu.",
      airtelMoneyNumber: '+243 999 864 008',
      airtelMoneyName: '',
      mpesaNumber: '+243 812 233 827',
      mpesaName: '',
      mobileMoneyProvider: '',
      mobileMoneyNumber: '',
      mobileMoneyName: '',
      bankName: '',
      accountHolder: '',
      accountNumber: '',
      iban: '',
      swiftBic: '',
      currency: '',
      branchAddress: '',
      additionalNote: '',
    },
  };

  const institutionalSections: InstitutionalSection[] = [
    {
      id: 'sec-historique',
      key: 'historique',
      title: 'Historique',
      order: 1,
      content:
        "L'Observatoire de la Situation des Enfants et des Femmes (OSEF-RDC) a été créé le 15 août 2018 avec son siège social établi à Uvira, dans la province du Sud-Kivu en République Démocratique du Congo. Face aux vulnérabilités persistantes affectant les enfants et les femmes dans l'Est du pays, l'organisation s'est structurée autour d'un mandat clair : observer, protéger, défendre et accompagner.",
      isConfigured: true,
      updatedAt: now,
    },
    {
      id: 'sec-presentation',
      key: 'presentation',
      title: 'Présentation générale',
      order: 2,
      content:
        "OSEF-RDC est une organisation humanitaire et de développement communautaire intervenant principalement dans l'Est de la République Démocratique du Congo, notamment dans les provinces du Sud-Kivu et du Nord-Kivu. Elle agit sous la direction exécutive de Mme KAJURU KASISI Alice.",
      isConfigured: true,
      updatedAt: now,
    },
    {
      id: 'sec-vision',
      key: 'vision',
      title: 'Vision',
      order: 3,
      content:
        "Bâtir des communautés résilientes dans l'Est de la République Démocratique du Congo où chaque enfant et chaque femme jouit pleinement de ses droits fondamentaux, vit en sécurité et participe activement au développement durable.",
      isConfigured: true,
      updatedAt: now,
    },
    {
      id: 'sec-mission',
      key: 'mission',
      title: 'Mission',
      order: 4,
      content:
        "Protéger – Défendre – Accompagner les enfants et les femmes en situation de vulnérabilité au Sud-Kivu et au Nord-Kivu à travers l'observation documentée, la prévention, l'appui multisectoriel et le plaidoyer institutionnel.",
      isConfigured: true,
      updatedAt: now,
    },
    {
      id: 'sec-objectif-global',
      key: 'objectif_global',
      title: 'Objectif global',
      order: 5,
      content:
        "Contribuer à l'amélioration durable des conditions de vie, de protection, de santé, d'éducation et de participation socio-économique des enfants et des femmes dans les zones d'intervention d'OSEF-RDC.",
      isConfigured: true,
      updatedAt: now,
    },
    {
      id: 'sec-objectifs-specifiques',
      key: 'objectifs_specifiques',
      title: 'Objectifs spécifiques',
      order: 6,
      content:
        "1. Renforcer la prévention et la réponse de protection en faveur des enfants vulnérables.\n2. Promouvoir la protection, les droits et l'autonomisation socio-économique des femmes.\n3. Faciliter l'accès à l'éducation, à la formation professionnelle, à la santé et à l'eau potable.\n4. Soutenir la cohésion sociale, la paix communautaire et la préservation de l'environnement.",
      isConfigured: true,
      updatedAt: now,
    },
    {
      id: 'sec-valeurs',
      key: 'valeurs',
      title: 'Valeurs',
      order: 7,
      content:
        "Dignité humaine · Confidentialité et protection des survivantes et des enfants · Redevabilité · Solidarité · Intégrité et neutralité humanitaire.",
      isConfigured: true,
      updatedAt: now,
    },
    {
      id: 'sec-principes',
      key: 'principes_fondamentaux',
      title: 'Principes fondamentaux',
      order: 8,
      content:
        "Approche centrée sur l'intérêt supérieur de l'enfant et le respect absolu de la confidentialité des bénéficiaires · Principe de ne pas nuire (Do No Harm) · Participation communautaire · Transparence administrative et financière.",
      isConfigured: true,
      updatedAt: now,
    },
    {
      id: 'sec-approche',
      key: 'approche_intervention',
      title: "Approche d'intervention",
      order: 9,
      content:
        "OSEF-RDC privilégie une méthodologie fondée sur l'observation rigoureuse de terrain, la mobilisation communautaire, l'accompagnement holistique des bénéficiaires et la coordination étroite avec les acteurs locaux, nationaux et internationaux.",
      isConfigured: true,
      updatedAt: now,
    },
    {
      id: 'sec-experience',
      key: 'experience_institutionnelle',
      title: 'Expérience institutionnelle',
      order: 10,
      content:
        "Depuis 2018, OSEF-RDC documente un accompagnement global de 2 000 personnes à travers ses axes d'intervention prioritaires :\n• Protection et accompagnement des enfants : 500 enfants protégés et accompagnés\n• Autonomisation des femmes : 450 femmes accompagnées\n• Encadrement et formation des jeunes : 450 jeunes encadrés et formés\n• Santé, droits humains et sensibilisation : 300 personnes sensibilisées et accompagnées\n• Assistance aux communautés vulnérables : 300 personnes assistées",
      isConfigured: true,
      updatedAt: now,
    },
    {
      id: 'sec-perspectives',
      key: 'perspectives',
      title: 'Perspectives',
      order: 11,
      content: '',
      isConfigured: false,
      updatedAt: now,
    },
    {
      id: 'sec-gouvernance',
      key: 'gouvernance_equipe',
      title: 'Gouvernance et équipe',
      order: 12,
      content:
        "Direction Exécutive : Mme KAJURU KASISI Alice.\nSiège social : Uvira, Province du Sud-Kivu, République Démocratique du Congo.\nLa composition détaillée des organes de gouvernance et des équipes techniques est administrable depuis le back-office.",
      isConfigured: true,
      updatedAt: now,
    },
  ];

  const domains: InterventionDomain[] = [
    {
      id: 'dom-1',
      slug: 'protection-enfant',
      number: '01',
      title: "Protection de l'enfant",
      shortDescription:
        "Prévention des risques, prise en charge et accompagnement psychosocial et juridique des enfants vulnérables.",
      presentation:
        "Ce domaine constitue l'un des piliers fondateurs d'OSEF-RDC depuis sa création le 15 août 2018 à Uvira. L'organisation veille à la prévention des violences, de l'exploitation et de la négligence envers les enfants, tout en respectant strictement la confidentialité et l'intérêt supérieur de chaque enfant.",
      objectives: [
        "Prévenir les violations des droits de l'enfant dans les communautés du Sud-Kivu et du Nord-Kivu.",
        "Assurer l'identification, l'orientation sécurisée et l'accompagnement des enfants en situation de vulnérabilité.",
        'Renforcer les mécanismes communautaires de protection de l’enfance.',
      ],
      axes: [
        'Observation et documentation confidentielle de la situation des enfants',
        'Espaces sûrs, écoute et soutien psychosocial',
        'Sensibilisation communautaire et plaidoyer sur les droits de l’enfant',
        'Référencement vers les services spécialisés et réinsertion familiale ou scolaire',
      ],
      imageUrl: '/src/assets/images/osef-official/enfants-communautes.jpg',
      imageAlt: "Protection et accompagnement des enfants par OSEF-RDC",
      updatedAt: now,
    },
    {
      id: 'dom-2',
      slug: 'protection-autonomisation-femmes',
      number: '02',
      title: 'Protection et autonomisation des femmes',
      shortDescription:
        'Identification des femmes vulnérables, accompagnement et initiatives favorisant leur autonomie.',
      presentation:
        "OSEF-RDC place la protection, la dignité et l'autonomisation des femmes au cœur de son mandat. L'action combine la prévention des violences basées sur le genre, l'orientation confidentielle des survivantes et le soutien à l'indépendance économique et décisionnelle.",
      objectives: [
        'Prévenir les violences faites aux femmes et promouvoir leurs droits fondamentaux.',
        'Garantir un accompagnement confidentiel, respectueux et digne des femmes vulnérables.',
        'Soutenir les activités génératrices de revenus et les initiatives collectives féminines.',
      ],
      axes: [
        'Prévention communautaire et sensibilisation sur les droits des femmes',
        'Orientation confidentielle et accompagnement psychosocial et juridique',
        'Appui à l’entrepreneuriat féminin et aux groupements solidaires',
        'Renforcement du leadership féminin dans la gouvernance locale',
      ],
      imageUrl: '/src/assets/images/osef-official/accompagnement-femme.jpg',
      imageAlt: "Accompagnement des femmes par l'équipe OSEF-RDC",
      updatedAt: now,
    },
    {
      id: 'dom-3',
      slug: 'education-formation-professionnelle',
      number: '03',
      title: 'Éducation et formation professionnelle',
      shortDescription:
        'Encadrement, formation et accompagnement des jeunes et des enfants pour renforcer leurs capacités.',
      presentation:
        "L'éducation et la formation qualifiante représentent un levier essentiel contre la vulnérabilité durable. OSEF-RDC soutient l'accès équitable des enfants à une éducation de qualité et accompagne les jeunes et les femmes vers des compétences professionnelles adaptées au tissu économique local.",
      objectives: [
        'Favoriser la scolarisation et le maintien scolaire des enfants, en particulier des filles.',
        'Développer des parcours de formation professionnelle et d’alphabétisation fonctionnelle.',
        'Appuyer un environnement d’apprentissage sûr et inclusif.',
      ],
      axes: [
        'Appui à la scolarisation et accompagnement socio-éducatif',
        'Ateliers de formation professionnelle et insertion socio-économique',
        'Alphabétisation et éducation non formelle des jeunes déscolarisés',
      ],
      imageUrl: '/src/assets/images/osef-official/encadrement-jeunes.jpg',
      imageAlt: 'Encadrement et formation des jeunes par OSEF-RDC',
      updatedAt: now,
    },
    {
      id: 'dom-4',
      slug: 'sante-nutrition-ssr',
      number: '04',
      title: 'Santé, nutrition et santé sexuelle et reproductive',
      shortDescription:
        'Actions de sensibilisation sur la santé, la nutrition, les droits humains et la dignité de chaque personne.',
      presentation:
        "Dans les zones affectées par les crises récurrentes de l'Est de la RDC, OSEF-RDC agit pour l'accès à l'information sanitaire fiable, la prévention de la malnutrition infantile et maternelle, ainsi que l'éducation et l'orientation en santé sexuelle et reproductive.",
      objectives: [
        'Contribuer à la prévention et au dépistage communautaire de la malnutrition chez les enfants et femmes enceintes.',
        'Améliorer l’accès à l’information et aux services en santé maternelle, néonatale et reproductive.',
        'Renforcer les pratiques familiales essentielles en matière de santé.',
      ],
      axes: [
        'Sensibilisation communautaire en nutrition et alimentation du jeune enfant',
        'Information et orientation en santé sexuelle et reproductive (SSR)',
        'Accompagnement préventif et coordination avec les structures sanitaires locales',
      ],
      imageUrl: '/src/assets/images/osef-official/sensibilisation-communautaire.jpg',
      imageAlt: 'Sensibilisation communautaire sur le terrain par OSEF-RDC',
      updatedAt: now,
    },
    {
      id: 'dom-5',
      slug: 'eau-hygiene-assainissement',
      number: '05',
      title: 'Eau, hygiène et assainissement',
      shortDescription:
        "Promotion des bonnes pratiques d'hygiène, accès sécurisé à l'eau potable et assainissement communautaire.",
      presentation:
        "L'accès à l'eau potable et à un assainissement digne protège directement la santé des enfants et allège la charge quotidienne des femmes et des jeunes filles. OSEF-RDC intègre le volet EHA (WASH) dans ses approches communautaires et scolaires.",
      objectives: [
        'Réduire les risques de maladies hydriques au sein des ménages et des écoles.',
        'Promouvoir les bonnes pratiques d’hygiène individuelle, menstruelle et collective.',
        'Appuyer la gestion communautaire durable des points d’eau et infrastructures sanitaires.',
      ],
      axes: [
        'Promotion de l’hygiène en milieu communautaire et scolaire',
        'Gestion de l’hygiène menstruelle et dignité des jeunes filles',
        'Appui au plaidoyer et aux initiatives d’accès à l’eau potable',
      ],
      imageUrl: '/src/assets/images/domain_sante_wash_1796979912322.jpg',
      imageAlt: 'Point d’eau potable communautaire et sensibilisation WASH',
      updatedAt: now,
    },
    {
      id: 'dom-6',
      slug: 'paix-cohesion-droits-humains',
      number: '06',
      title: 'Paix, cohésion sociale et droits humains',
      shortDescription:
        'Dialogue communautaire, prévention des conflits, culture de la paix et défense des droits humains.',
      presentation:
        "Dans le Sud-Kivu et le Nord-Kivu, le relèvement durable passe par le dialogue inclusif et la protection des droits humains. OSEF-RDC encourage la participation des femmes et des jeunes aux espaces de médiation communautaire et de consolidation de la paix.",
      objectives: [
        'Promouvoir la culture de la paix et la résolution pacifique des conflits locaux.',
        'Renforcer la connaissance et la défense des droits humains fondamentaux.',
        'Soutenir la participation citoyenne et inclusive des femmes et des jeunes.',
      ],
      axes: [
        'Cadres de dialogue intercommunautaire et cohésion sociale',
        'Éducation civique, sensibilisation aux droits humains et plaidoyer',
        'Promotion du rôle des femmes dans la consolidation de la paix',
      ],
      imageUrl: '/src/assets/images/osef-official/atelier-osef.jpg',
      imageAlt: 'Atelier de concertation et de dialogue communautaire OSEF-RDC',
      updatedAt: now,
    },
    {
      id: 'dom-7',
      slug: 'environnement-developpement-durable',
      number: '07',
      title: 'Environnement et développement durable',
      shortDescription:
        'Résilience climatique, gestion durable des ressources naturelles et éducation environnementale.',
      presentation:
        "La dégradation environnementale et les chocs climatiques fragilisent particulièrement les familles rurales, les femmes et les enfants. OSEF-RDC accompagne les communautés vers des pratiques écologiques durables et une résilience accrue face aux risques naturels.",
      objectives: [
        'Sensibiliser les communautés et les écoles à la protection de l’environnement.',
        'Encourager les initiatives locales de reboisement, d’agroécologie et de gestion des déchets.',
        'Renforcer la résilience des ménages vulnérables face aux aléas climatiques.',
      ],
      axes: [
        'Éducation environnementale et mobilisation communautaire',
        'Appui aux initiatives de reboisement et de gestion durable des terres',
        'Prévention communautaire des risques climatiques et environnementaux',
      ],
      imageUrl: '/src/assets/images/domain_paix_environnement_1796979916179.jpg',
      imageAlt: 'Agroforesterie communautaire et développement durable dans le Kivu',
      updatedAt: now,
    },
  ];

  const categories: CategoryItem[] = [
    { id: 'cat-articles', slug: 'articles', name: 'Articles', description: 'Analyses et récits de terrain.' },
    { id: 'cat-actualites', slug: 'actualites', name: 'Actualités', description: "Nouvelles institutionnelles d'OSEF-RDC." },
    { id: 'cat-communiques', slug: 'communiques', name: 'Communiqués', description: 'Prises de position et communiqués officiels.' },
    { id: 'cat-rapports', slug: 'rapports', name: 'Rapports', description: "Rapports annuels, de suivi et d'observation." },
    { id: 'cat-etudes', slug: 'etudes-et-recherches', name: 'Études et recherches', description: "Travaux d'observation et recherches documentaires." },
    { id: 'cat-sensibilisation', slug: 'sensibilisation', name: 'Sensibilisation', description: 'Fiches et campagnes de sensibilisation.' },
  ];

  const zones: ZoneLocality[] = [
    {
      id: 'zone-uvira',
      province: 'Sud-Kivu',
      name: 'Uvira — Commune de Mulongwe',
      role: 'Siège social',
      notes: 'Quartier Kakombe, Avenue Reboisement — Siège social depuis le 15 août 2018.',
      active: true,
    },
    {
      id: 'zone-bukavu',
      province: 'Sud-Kivu',
      name: "Bukavu — Commune d'Ibanda",
      role: 'Coordination Bukavu',
      notes: 'Quartier Nyalukemba, Avenue Emery Patrice Lumumba.',
      active: true,
    },
    {
      id: 'zone-nord-kivu',
      province: 'Nord-Kivu',
      name: 'Province du Nord-Kivu',
      role: "Zone d'intervention provinciale",
      notes: "Interventions humanitaires et de protection dans l'Est de la RDC.",
      active: true,
    },
  ];

  const partners: PartnerItem[] = [
    { id: 'part-zoa', name: 'ZOA', category: 'onu_international', description: 'Partenaire et collaborateur international.', logoUrl: '', websiteUrl: '', published: true, createdAt: now },
    { id: 'part-wfl', name: 'WOMEN FUTURE LIFE', category: 'societe_civile', description: 'Organisation partenaire pour la promotion et l’accompagnement des femmes.', logoUrl: '', websiteUrl: '', published: true, createdAt: now },
    { id: 'part-elite', name: 'ELITE MEDIA PRODUCTION', category: 'technique', description: 'Partenaire technique en communication et production média.', logoUrl: '', websiteUrl: '', published: true, createdAt: now },
    { id: 'part-capd', name: 'CAPD / ASBL', category: 'societe_civile', description: 'Organisation partenaire de la société civile.', logoUrl: '', websiteUrl: '', published: true, createdAt: now },
    { id: 'part-apcteu', name: 'APCTEU', category: 'societe_civile', description: 'Partenaire communautaire et associatif.', logoUrl: '', websiteUrl: '', published: true, createdAt: now },
    { id: 'part-anurd', name: 'ANU-RDC', category: 'societe_civile', description: 'Partenaire et collaborateur national.', logoUrl: '', websiteUrl: '', published: true, createdAt: now },
    { id: 'part-orgfem', name: 'Organisations féminines', category: 'societe_civile', description: 'Réseaux locaux d’organisations féminines collaborant avec OSEF-RDC.', logoUrl: '', websiteUrl: '', published: true, createdAt: now },
    { id: 'part-sociv', name: 'Société civile', category: 'societe_civile', description: 'Acteurs de la société civile du Sud-Kivu et du Nord-Kivu.', logoUrl: '', websiteUrl: '', published: true, createdAt: now },
    { id: 'part-autloc', name: 'Autorités locales', category: 'institutionnel', description: 'Collaboration institutionnelle avec les autorités administratives et locales.', logoUrl: '', websiteUrl: '', published: true, createdAt: now },
  ];

  const gallery: GalleryItem[] = [
    {
      id: 'gal-sensibilisation',
      title: 'Sensibilisation et identification',
      description: 'Séance de sensibilisation communautaire et d’identification des personnes vulnérables menée par les équipes d’OSEF-RDC.',
      mediaType: 'photo',
      mediaUrl: '/src/assets/images/osef-official/sensibilisation-communautaire.jpg',
      activityType: 'sensibilisation',
      location: 'Uvira, Sud-Kivu',
      published: true,
      createdAt: now,
    },
    {
      id: 'gal-femmes',
      title: 'Accompagnement des femmes',
      description: 'Activités d’accompagnement, d’écoute et de soutien à l’autonomisation des femmes vulnérables.',
      mediaType: 'photo',
      mediaUrl: '/src/assets/images/osef-official/accompagnement-femme.jpg',
      activityType: 'terrain',
      location: 'Sud-Kivu',
      published: true,
      createdAt: now,
    },
    {
      id: 'gal-enfants',
      title: 'Protection et accompagnement des enfants',
      description: 'Actions de terrain dédiées à la protection, à l’encadrement et au bien-être des enfants.',
      mediaType: 'photo',
      mediaUrl: '/src/assets/images/osef-official/enfants-communautes.jpg',
      activityType: 'terrain',
      location: 'Sud-Kivu',
      published: true,
      createdAt: now,
    },
    {
      id: 'gal-atelier',
      title: 'Ateliers et formation',
      description: 'Atelier de formation et de renforcement des capacités animé par l’équipe OSEF-RDC.',
      mediaType: 'photo',
      mediaUrl: '/src/assets/images/osef-official/atelier-osef.jpg',
      activityType: 'formation',
      location: 'Sud-Kivu',
      published: true,
      createdAt: now,
    },
    {
      id: 'gal-reunion',
      title: "Concertation de l'équipe",
      description: 'Séance de planification et de coordination interne de l’équipe OSEF-RDC.',
      mediaType: 'photo',
      mediaUrl: '/src/assets/images/osef-official/reunion-equipe.jpg',
      activityType: 'institutionnel',
      location: 'Siège Uvira',
      published: true,
      createdAt: now,
    },
    {
      id: 'gal-jeunes',
      title: 'Encadrement des jeunes',
      description: 'Activité d’encadrement, de sensibilisation et de formation des jeunes dans la communauté.',
      mediaType: 'photo',
      mediaUrl: '/src/assets/images/osef-official/encadrement-jeunes.jpg',
      activityType: 'formation',
      location: 'Sud-Kivu',
      published: true,
      createdAt: now,
    },
    {
      id: 'gal-equipe',
      title: 'Équipe OSEF-RDC sur le terrain',
      description: 'Mobilisation de l’équipe OSEF-RDC auprès des communautés vulnérables.',
      mediaType: 'photo',
      mediaUrl: '/src/assets/images/osef-official/equipe-osef.jpg',
      activityType: 'institutionnel',
      location: 'Est de la RDC',
      published: true,
      createdAt: now,
    },
  ];

  const articles: ArticleItem[] = [
    {
      id: 'art-sensibilisation-identification',
      slug: 'sensibilisation-et-identification-communautaire',
      title: 'Sensibilisation et identification communautaire dans le Sud-Kivu',
      categoryId: 'cat-actualites',
      excerpt: "Actions de sensibilisation de proximité, d'identification et d'orientation menées par OSEF-RDC auprès des communautés vulnérables.",
      content: "Les équipes de l'Observatoire de la Situation des Enfants et des Femmes (OSEF-RDC) mènent régulièrement des séances de sensibilisation communautaire, d'identification et d'orientation en collaboration avec les communautés et les acteurs locaux.\n\nCes descentes sur le terrain permettent de repérer les enfants en situation de rue ou de vulnérabilité ainsi que les femmes ayant besoin d'un accompagnement confidentiel et adapté.",
      coverImageUrl: '/src/assets/images/osef-official/sensibilisation-communautaire.jpg',
      authorName: 'Équipe OSEF-RDC',
      published: true,
      publishedAt: now.slice(0, 10),
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'art-accompagnement-femmes',
      slug: 'protection-et-accompagnement-des-femmes',
      title: "Protection et accompagnement pour l'autonomisation des femmes",
      categoryId: 'cat-articles',
      excerpt: "Identification des femmes vulnérables, accompagnement psychosocial et soutien aux initiatives favorisant leur autonomie.",
      content: "Depuis 2018, OSEF-RDC a accompagné 450 femmes à travers des actions de sensibilisation sur leurs droits, d'orientation et d'appui à l'autonomisation socio-économique.\n\nEn collaboration avec les organisations féminines et les partenaires locaux, l'organisation œuvre chaque jour pour renforcer le pouvoir d'agir des femmes dans le Sud-Kivu et le Nord-Kivu.",
      coverImageUrl: '/src/assets/images/osef-official/accompagnement-femme.jpg',
      authorName: 'Équipe OSEF-RDC',
      published: true,
      publishedAt: now.slice(0, 10),
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'art-protection-enfants',
      slug: 'protection-et-accompagnement-des-enfants',
      title: 'Protection et accompagnement des enfants en situation de vulnérabilité',
      categoryId: 'cat-articles',
      excerpt: "Sensibilisation, identification et accompagnement de 500 enfants protégés depuis la création d'OSEF-RDC en 2018.",
      content: "Au cœur de la mission d'OSEF-RDC (« Protéger – Défendre – Accompagner »), la protection de l'enfant mobilise nos équipes d'Uvira, de Bukavu et de nos zones d'intervention.\n\n500 enfants ont déjà bénéficié d'actions de protection, d'orientation et d'accompagnement communautaire depuis 2018.",
      coverImageUrl: '/src/assets/images/osef-official/enfants-communautes.jpg',
      authorName: 'Équipe OSEF-RDC',
      published: true,
      publishedAt: now.slice(0, 10),
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'art-encadrement-jeunes',
      slug: 'encadrement-et-formation-des-jeunes',
      title: 'Ateliers, formation et encadrement des jeunes',
      categoryId: 'cat-actualites',
      excerpt: "450 jeunes encadrés et formés à travers des ateliers pratiques et des séances de renforcement des capacités.",
      content: "OSEF-RDC organise des ateliers de formation et d'encadrement destinés aux jeunes afin de renforcer leurs capacités, promouvoir les droits humains et soutenir la cohésion sociale au sein des communautés locales.",
      coverImageUrl: '/src/assets/images/osef-official/encadrement-jeunes.jpg',
      authorName: 'Équipe OSEF-RDC',
      published: true,
      publishedAt: now.slice(0, 10),
      createdAt: now,
      updatedAt: now,
    },
  ];

  const starterCampaign: NewsletterCampaign = {
    id: 'nl-modele-journal-hebdo',
    templateStyle: 'journal_hebdo',
    editionLabel: 'Le Journal Hebdomadaire · Édition N° 01',
    subject: 'Résumé hebdomadaire de nos activités — OSEF-RDC',
    preheader:
      'Le point complet sur les actions publiées cette semaine au Sud-Kivu et au Nord-Kivu.',
    heroImageUrl: '/src/assets/images/osef-official/sensibilisation-communautaire.jpg',
    greeting: 'Chers partenaires, membres et abonnés d’OSEF-RDC,',
    introText:
      'Retrouvez chaque semaine l’essentiel de nos interventions de terrain, formations et actions de protection publiées sur notre plateforme officielle.',
    mainTitle: 'Bilan hebdomadaire : nos équipes mobilisées auprès des communautés',
    mainBody:
      "Au cours de la semaine écoulée, nos équipes basées à Uvira et Bukavu ont poursuivi les séances de sensibilisation communautaire, d'encadrement des jeunes et d'accompagnement des femmes et enfants vulnérables.\n\nConsultez ci-dessous les articles publiés cette semaine ainsi que les liens directs vers les rapports complets sur notre site.",
    featuredArticleIds: articles.slice(0, 2).map((a) => a.id),
    ctaLabel: 'Lire toutes nos publications de la semaine',
    ctaUrl: '/publications',
    footerNote:
      "OSEF-RDC — Protéger – Défendre – Accompagner · Siège social : Uvira, Sud-Kivu, RDC.",
    status: 'brouillon',
    weeklyRecurrence: 'hebdomadaire',
    sentCount: 0,
    failedCount: 0,
    createdAt: now,
    updatedAt: now,
  };

  const magazineCampaign: NewsletterCampaign = {
    id: 'nl-modele-magazine-programme',
    templateStyle: 'magazine_alterne',
    editionLabel: 'OSEF & VOUS · Édition Magazine',
    subject: 'À découvrir cette semaine : protection, autonomisation et terrain',
    preheader:
      'Des récits de terrain illustrés et des conseils pratiques issus de nos programmes au Kivu.',
    heroImageUrl: '/src/assets/images/osef-official/encadrement-jeunes.jpg',
    greeting: 'Bonjour chers abonnés,',
    introText:
      'Parcourez nos actions récentes en un coup d’œil grâce à ce format visuel optimisé pour ordinateur et téléphone.',
    mainTitle: 'Comment nos programmes renforcent la résilience locale ?',
    mainBody:
      'Chaque article ci-dessous vous donne accès directement à nos témoignages, fiches projets et moyens de soutenir nos interventions.',
    featuredArticleIds: articles.slice(0, 3).map((a) => a.id),
    ctaLabel: 'Soutenir nos actions sur le terrain',
    ctaUrl: '/faire-un-don',
    footerNote:
      "OSEF-RDC — Protéger – Défendre – Accompagner · Siège social : Uvira, Sud-Kivu, RDC.",
    status: 'brouillon',
    weeklyRecurrence: 'aucune',
    sentCount: 0,
    failedCount: 0,
    createdAt: now,
    updatedAt: now,
  };

  return {
    settings,
    institutionalSections,
    domains,
    categories,
    projects: [],
    articles,
    partners,
    gallery,
    documents: [],
    zones,
    users: [],
    messages: [],
    subscribers: [],
    newsletterCampaigns: [starterCampaign, magazineCampaign],
    serverIntegrations: {},
    socialAccounts: [],
    socialPublishRequests: [],
    socialDispatchHistory: [],
    activityLog: [],
  };
}

let memoryState: DatabaseState | null = null;

function syncOfficialBaselineIfEmpty(state: DatabaseState): boolean {
  const defaults = createInitialState();
  let changed = false;

  if (state.gallery.length === 0) {
    state.gallery = defaults.gallery;
    changed = true;
  }
  if (state.partners.length === 0) {
    state.partners = defaults.partners;
    changed = true;
  }
  if (state.articles.length === 0) {
    state.articles = defaults.articles;
    changed = true;
  }
  if (!state.settings.logoUrl) {
    state.settings.logoUrl = defaults.settings.logoUrl;
    changed = true;
  }
  if (!state.settings.socialLinks.facebook && !state.settings.socialLinks.twitter) {
    state.settings.socialLinks = {
      ...state.settings.socialLinks,
      ...defaults.settings.socialLinks,
    };
    state.settings.headquarters = defaults.settings.headquarters;
    state.settings.phone = defaults.settings.phone;
    changed = true;
  }
  if (!state.settings.donationInfo) {
    state.settings.donationInfo = defaults.settings.donationInfo;
    changed = true;
  } else {
    if (!state.settings.donationInfo.airtelMoneyNumber) {
      state.settings.donationInfo.airtelMoneyNumber = '+243 999 864 008';
      changed = true;
    }
    if (!state.settings.donationInfo.mpesaNumber) {
      state.settings.donationInfo.mpesaNumber = '+243 812 233 827';
      changed = true;
    }
  }
  if (!state.newsletterCampaigns || state.newsletterCampaigns.length === 0) {
    state.newsletterCampaigns = defaults.newsletterCampaigns;
    changed = true;
  } else {
    for (const camp of state.newsletterCampaigns) {
      if (!camp.templateStyle) {
        camp.templateStyle = 'journal_hebdo';
        changed = true;
      }
    }
    const hasMagazineStarter = state.newsletterCampaigns.some(
      (c) => c.id === 'nl-modele-magazine-programme' || c.templateStyle === 'magazine_alterne',
    );
    if (!hasMagazineStarter && defaults.newsletterCampaigns?.[1]) {
      state.newsletterCampaigns.push(defaults.newsletterCampaigns[1]);
      changed = true;
    }
  }
  if (!state.serverIntegrations) {
    state.serverIntegrations = {};
    changed = true;
  }
  if (!state.socialAccounts) {
    state.socialAccounts = [];
    const legacy = state.serverIntegrations;
    const nowIso = new Date().toISOString();
    if (legacy.fbPageId && legacy.fbPageAccessToken) {
      state.socialAccounts.push({
        id: 'org-acc-fb-legacy',
        platform: 'facebook',
        accountName: `Page Facebook OSEF-RDC (${legacy.fbPageId})`,
        externalId: legacy.fbPageId,
        pageUrl: `https://www.facebook.com/${encodeURIComponent(legacy.fbPageId)}`,
        active: true,
        connectedByUserId: 'system',
        connectedByName: 'Organisation OSEF-RDC',
        connectedByEmail: state.settings.email || 'admin@osef-rdc.org',
        connectedAt: nowIso,
        accessToken: legacy.fbPageAccessToken,
      });
    }
    if (legacy.linkedinOrgUrn && legacy.linkedinAccessToken) {
      state.socialAccounts.push({
        id: 'org-acc-li-legacy',
        platform: 'linkedin',
        accountName: `Page LinkedIn OSEF-RDC`,
        externalId: legacy.linkedinOrgUrn,
        active: true,
        connectedByUserId: 'system',
        connectedByName: 'Organisation OSEF-RDC',
        connectedByEmail: state.settings.email || 'admin@osef-rdc.org',
        connectedAt: nowIso,
        accessToken: legacy.linkedinAccessToken,
      });
    }
    if (legacy.socialWebhookUrl) {
      state.socialAccounts.push({
        id: 'org-acc-wh-legacy',
        platform: 'webhook',
        accountName: 'Webhook multi-réseaux OSEF-RDC',
        externalId: legacy.socialWebhookUrl,
        active: true,
        connectedByUserId: 'system',
        connectedByName: 'Organisation OSEF-RDC',
        connectedByEmail: state.settings.email || 'admin@osef-rdc.org',
        connectedAt: nowIso,
        webhookSecret: legacy.socialWebhookSecret,
      });
    }
    changed = true;
  }
  if (!state.socialPublishRequests) {
    state.socialPublishRequests = [];
    changed = true;
  }
  if (!state.socialDispatchHistory) {
    state.socialDispatchHistory = [];
    for (const art of state.articles) {
      for (const rec of art.socialDispatches || []) {
        state.socialDispatchHistory.push({
          ...rec,
          status: rec.status || 'succes',
          articleId: art.id,
          articleTitle: art.title,
          articleSlug: art.slug,
        });
      }
    }
    changed = true;
  }
  const expSec = state.institutionalSections.find((s) => s.key === 'experience_institutionnelle');
  if (expSec && !expSec.content) {
    const defExp = defaults.institutionalSections.find((s) => s.key === 'experience_institutionnelle');
    if (defExp) {
      expSec.content = defExp.content;
      expSec.isConfigured = true;
      changed = true;
    }
  }
  if (state.zones.length <= 3) {
    state.zones = defaults.zones;
    changed = true;
  }
  // Ensure domain visuals showcase authentic field photos where matching
  for (const dom of state.domains) {
    const defDom = defaults.domains.find((d) => d.id === dom.id);
    if (defDom && dom.imageUrl.startsWith('/src/assets/images/domain_')) {
      dom.imageUrl = defDom.imageUrl;
      dom.imageAlt = defDom.imageAlt;
      changed = true;
    }
  }

  return changed;
}

function loadLocalState(): DatabaseState {
  if (memoryState) return memoryState;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as DatabaseState;
      if (syncOfficialBaselineIfEmpty(parsed)) {
        saveLocalState(parsed);
      } else {
        memoryState = parsed;
      }
      return memoryState!;
    } catch (err) {
      console.error('Failed to read local database file, reinitializing:', err);
    }
  }
  const initial = createInitialState();
  saveLocalState(initial);
  return initial;
}

function saveLocalState(state: DatabaseState): void {
  memoryState = state;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${DB_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

let cachedSupabaseState: DatabaseState | null = null;
let cachedSupabaseAt = 0;
const SUPABASE_CACHE_TTL_MS = 4000;

export function isCloudDatabaseConfigured(): boolean {
  return Boolean(
    process.env['SUPABASE_URL'] &&
      (process.env['SUPABASE_SERVICE_ROLE_KEY'] || process.env['SUPABASE_SECRET_KEY']),
  );
}

/**
 * Note on Supabase adapter:
 * When SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided, `getSupabaseAdminClient()`
 * connects to PostgreSQL. For synchronized persistence in preview runtime
 * when external Supabase keys are absent, state is persisted atomically on disk in `data/osef-db.json`.
 */
export async function getFullState(): Promise<DatabaseState> {
  const supabase = getSupabaseAdminClient();
  if (supabase) {
    if (cachedSupabaseState && Date.now() - cachedSupabaseAt < SUPABASE_CACHE_TTL_MS) {
      return cachedSupabaseState;
    }
    try {
      const { data, error } = await supabase
        .from('osef_app_state')
        .select('payload')
        .eq('id', 'primary')
        .maybeSingle();
      if (!error && data?.payload) {
        cachedSupabaseState = data.payload as DatabaseState;
        cachedSupabaseAt = Date.now();
        return cachedSupabaseState;
      }
      if (!error && !data) {
        const localOrSeed = loadLocalState();
        const { error: upsertErr } = await supabase
          .from('osef_app_state')
          .upsert({ id: 'primary', payload: localOrSeed, updated_at: new Date().toISOString() });
        if (!upsertErr) {
          cachedSupabaseState = localOrSeed;
          cachedSupabaseAt = Date.now();
        }
        return localOrSeed;
      }
      if (error) {
        console.error('Supabase read error (table osef_app_state):', error.message);
      }
    } catch (err) {
      console.error('Supabase read fallback to local persistent store:', err);
    }
  }
  return loadLocalState();
}

let commitQueue: Promise<unknown> = Promise.resolve();

export function commitState(
  mutator: (state: DatabaseState) => DatabaseState | void,
): Promise<DatabaseState> {
  const task = commitQueue.then(async () => {
    cachedSupabaseAt = 0;
    const current = await getFullState();
    const cloned = structuredClone(current);
    const next = mutator(cloned) ?? cloned;

    const supabase = getSupabaseAdminClient();
    if (supabase) {
      try {
        const { error } = await supabase
          .from('osef_app_state')
          .upsert({ id: 'primary', payload: next, updated_at: new Date().toISOString() });
        if (error) {
          console.error('Supabase commit error:', error);
        } else {
          cachedSupabaseState = next;
          cachedSupabaseAt = Date.now();
        }
      } catch (err) {
        console.error('Supabase commit exception:', err);
      }
    }

    saveLocalState(next);
    return next;
  });

  commitQueue = task.catch(() => {});
  return task;
}

export function appendActivity(
  state: DatabaseState,
  actorEmail: string,
  action: string,
  entityType: string,
  entityLabel: string,
): void {
  state.activityLog.unshift({
    id: crypto.randomUUID(),
    actorEmail,
    action,
    entityType,
    entityLabel,
    createdAt: new Date().toISOString(),
  });
  if (state.activityLog.length > 50) {
    state.activityLog = state.activityLog.slice(0, 50);
  }
}

export function buildPublicData(state: DatabaseState): PublicSiteData {
  return {
    settings: state.settings,
    institutionalSections: [...state.institutionalSections].sort(
      (a, b) => a.order - b.order,
    ),
    domains: state.domains,
    categories: state.categories,
    projects: state.projects.filter((p) => p.published),
    articles: state.articles
      .filter((a) => a.published)
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)),
    partners: state.partners.filter((p) => p.published),
    gallery: state.gallery.filter((g) => g.published),
    documents: state.documents.filter((d) => d.published),
    zones: state.zones.filter((z) => z.active),
  };
}

export function buildDashboardStats(state: DatabaseState): AdminDashboardStats {
  const projectsByStatus = {
    en_cours: state.projects.filter((p) => p.status === 'en_cours').length,
    realise: state.projects.filter((p) => p.status === 'realise').length,
    en_preparation: state.projects.filter((p) => p.status === 'en_preparation').length,
  };

  const totalArticleViews = state.articles.reduce((sum, art) => sum + (art.viewsCount || 0), 0);

  return {
    projectsCount: state.projects.length,
    projectsByStatus,
    articlesCount: state.articles.length,
    totalArticleViews,
    partnersCount: state.partners.length,
    messagesCount: state.messages.length,
    unreadMessagesCount: state.messages.filter((m) => m.status === 'nouveau').length,
    subscribersCount: state.subscribers.length,
    activeSubscribersCount: state.subscribers.filter((s) => s.status === 'actif').length,
    galleryCount: state.gallery.length,
    documentsCount: state.documents.length,
    recentActivity: state.activityLog.slice(0, 12),
  };
}

export function buildTokenHint(secret?: string): string | undefined {
  if (!secret || !secret.trim()) return undefined;
  const trimmed = secret.trim();
  if (trimmed.length <= 6) return '••••••';
  return `••••${trimmed.slice(-4)}`;
}

export function resolveUserSocialPermissions(
  role: UserRole,
  custom?: Partial<SocialPermissions>,
): SocialPermissions {
  if (role === 'super_admin') {
    return {
      canConnectAccounts: true,
      canPublishDirect: true,
      canScheduleOrSubmit: true,
      canManagePermissions: true,
      canViewAllHistory: true,
      allowedSocialAccountIds: 'all',
    };
  }

  const defaultsByRole: Record<Exclude<UserRole, 'super_admin'>, SocialPermissions> = {
    admin: {
      canConnectAccounts: true,
      canPublishDirect: true,
      canScheduleOrSubmit: true,
      canManagePermissions: false,
      canViewAllHistory: true,
      allowedSocialAccountIds: 'all',
    },
    comm_manager: {
      canConnectAccounts: false,
      canPublishDirect: false,
      canScheduleOrSubmit: true,
      canManagePermissions: false,
      canViewAllHistory: true,
      allowedSocialAccountIds: 'all',
    },
    editor: {
      canConnectAccounts: false,
      canPublishDirect: false,
      canScheduleOrSubmit: true,
      canManagePermissions: false,
      canViewAllHistory: false,
      allowedSocialAccountIds: 'all',
    },
  };

  const base = defaultsByRole[role];
  const allowedSocialAccountIds =
    custom?.allowedSocialAccountIds === 'all'
      ? 'all'
      : Array.isArray(custom?.allowedSocialAccountIds)
        ? custom.allowedSocialAccountIds.map((id) => String(id)).filter(Boolean)
        : base.allowedSocialAccountIds;

  return {
    canConnectAccounts:
      typeof custom?.canConnectAccounts === 'boolean'
        ? custom.canConnectAccounts
        : base.canConnectAccounts,
    canPublishDirect:
      typeof custom?.canPublishDirect === 'boolean'
        ? custom.canPublishDirect
        : base.canPublishDirect,
    canScheduleOrSubmit:
      typeof custom?.canScheduleOrSubmit === 'boolean'
        ? custom.canScheduleOrSubmit
        : base.canScheduleOrSubmit,
    canManagePermissions: false,
    canViewAllHistory:
      typeof custom?.canViewAllHistory === 'boolean'
        ? custom.canViewAllHistory
        : base.canViewAllHistory,
    allowedSocialAccountIds,
  };
}

export function sanitizeSocialAccount(
  acc: StoredOrganizationSocialAccount,
): OrganizationSocialAccountPublic {
  const secretValue = acc.accessToken || acc.webhookSecret || acc.apiKey || '';
  return {
    id: acc.id,
    platform: acc.platform,
    accountName: acc.accountName,
    externalId: acc.externalId,
    pageUrl: acc.pageUrl,
    active: acc.active,
    connectedByUserId: acc.connectedByUserId,
    connectedByName: acc.connectedByName,
    connectedByEmail: acc.connectedByEmail,
    connectedAt: acc.connectedAt,
    lastVerifiedAt: acc.lastVerifiedAt,
    lastVerificationStatus: acc.lastVerificationStatus,
    lastVerificationDetail: acc.lastVerificationDetail,
    tokenHint: buildTokenHint(secretValue),
    isEnvManaged: acc.isEnvManaged,
  };
}

export function sanitizeUser(
  user: StoredAdminUser,
  sessions?: StoredAdminSession[],
): AdminUserPublic {
  const activeSessionsCount = sessions
    ? sessions.filter(
        (s) => s.userId === user.id && s.sessionVersion === (user.sessionVersion ?? 1),
      ).length
    : undefined;
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    active: user.active,
    approvalStatus: user.approvalStatus ?? (user.active ? 'active' : 'pending_approval'),
    requestNote: user.requestNote,
    socialPermissions: resolveUserSocialPermissions(user.role, user.socialPermissions),
    activeSessionsCount,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
  };
}

export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Super administrateur',
  admin: 'Administrateur',
  comm_manager: 'Responsable communication',
  editor: 'Éditeur',
};
