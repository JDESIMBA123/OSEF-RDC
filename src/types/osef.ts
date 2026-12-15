export type UserRole = 'super_admin' | 'admin' | 'comm_manager' | 'editor';

export type SocialPlatform = 'facebook' | 'instagram' | 'linkedin' | 'twitter' | 'webhook';

export interface SocialPermissions {
  canConnectAccounts: boolean;
  canPublishDirect: boolean;
  canScheduleOrSubmit: boolean;
  canManagePermissions: boolean;
  canViewAllHistory: boolean;
  allowedSocialAccountIds: string[] | 'all';
}

export interface AdminUserPublic {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  active: boolean;
  approvalStatus?: 'active' | 'pending_approval' | 'invited';
  requestNote?: string;
  socialPermissions?: SocialPermissions;
  activeSessionsCount?: number;
  createdAt: string;
  lastLoginAt?: string;
}

export interface DonationInfo {
  introText: string;
  airtelMoneyNumber?: string;
  airtelMoneyName?: string;
  mpesaNumber?: string;
  mpesaName?: string;
  mobileMoneyProvider: string;
  mobileMoneyNumber: string;
  mobileMoneyName: string;
  bankName: string;
  accountHolder: string;
  accountNumber: string;
  iban: string;
  swiftBic: string;
  currency: string;
  branchAddress: string;
  additionalNote: string;
}

export interface SiteSettings {
  orgName: string;
  acronym: string;
  slogan: string;
  foundedDate: string;
  headquarters: string;
  executiveDirector: string;
  email: string;
  phone: string;
  interventionProvinces: string;
  logoUrl: string;
  heroTitle: string;
  heroSubtitle: string;
  seoTitle: string;
  seoDescription: string;
  collaborationTitle: string;
  collaborationText: string;
  socialLinks: {
    facebook: string;
    linkedin: string;
    twitter: string;
    whatsapp: string;
  };
  donationInfo?: DonationInfo;
}

export interface InstitutionalSection {
  id: string;
  key: string;
  title: string;
  order: number;
  content: string;
  isConfigured: boolean;
  updatedAt: string;
}

export interface InterventionDomain {
  id: string;
  slug: string;
  number: string;
  title: string;
  shortDescription: string;
  presentation: string;
  objectives: string[];
  axes: string[];
  imageUrl: string;
  imageAlt: string;
  updatedAt: string;
}

export type ProjectStatus = 'en_cours' | 'realise' | 'en_preparation';

export interface ProjectItem {
  id: string;
  slug: string;
  title: string;
  status: ProjectStatus;
  domainSlug: string;
  zone: string;
  locality: string;
  startDate: string;
  endDate?: string;
  summary: string;
  description: string;
  documentedResults: string[];
  partnerIds: string[];
  coverImageUrl: string;
  galleryImages: string[];
  documentIds: string[];
  published: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CategoryItem {
  id: string;
  slug: string;
  name: string;
  description: string;
}

export interface SocialDispatchRecord {
  id: string;
  accountId?: string;
  accountName?: string;
  platform: SocialPlatform | 'whatsapp';
  mode: 'auto_api' | 'manuel';
  status?: 'succes' | 'echec' | 'en_attente';
  dispatchedAt: string;
  dispatchedById?: string;
  dispatchedByName?: string;
  dispatchedByEmail?: string;
  postUrl?: string;
  externalPostId?: string;
  note?: string;
}

export interface SocialDispatchHistoryEntry extends SocialDispatchRecord {
  articleId: string;
  articleTitle: string;
  articleSlug: string;
}

export interface OrganizationSocialAccountPublic {
  id: string;
  platform: SocialPlatform;
  accountName: string;
  externalId: string;
  pageUrl?: string;
  active: boolean;
  connectedByUserId: string;
  connectedByName: string;
  connectedByEmail: string;
  connectedAt: string;
  lastVerifiedAt?: string;
  lastVerificationStatus?: 'ok' | 'error';
  lastVerificationDetail?: string;
  tokenHint?: string;
  isEnvManaged?: boolean;
}

export interface SocialPublishRequest {
  id: string;
  articleId: string;
  articleTitle: string;
  articleSlug: string;
  customMessage: string;
  targetAccountIds: string[];
  requestedById: string;
  requestedByName: string;
  requestedByEmail: string;
  status: 'en_attente' | 'approuve' | 'refuse';
  reviewedByName?: string;
  reviewedAt?: string;
  reviewNote?: string;
  createdAt: string;
}

export interface ArticleItem {
  id: string;
  slug: string;
  title: string;
  categoryId: string;
  excerpt: string;
  content: string;
  coverImageUrl: string;
  authorName: string;
  documentId?: string;
  seoTitle?: string;
  seoDescription?: string;
  published: boolean;
  reviewStatus?: 'approved' | 'pending_review';
  publishedAt: string;
  viewsCount?: number;
  socialDispatches?: SocialDispatchRecord[];
  createdAt: string;
  updatedAt: string;
}

export type PartnerCategory =
  | 'institutionnel'
  | 'technique'
  | 'financier'
  | 'onu_international'
  | 'societe_civile';

export interface PartnerItem {
  id: string;
  name: string;
  category: PartnerCategory;
  description: string;
  logoUrl: string;
  websiteUrl: string;
  published: boolean;
  createdAt: string;
}

export type GalleryActivityType =
  | 'terrain'
  | 'formation'
  | 'sensibilisation'
  | 'institutionnel';

export type GalleryMediaType = 'photo' | 'video';

export interface GalleryItem {
  id: string;
  title: string;
  description: string;
  mediaType: GalleryMediaType;
  mediaUrl: string;
  activityType: GalleryActivityType;
  projectId?: string;
  location?: string;
  capturedDate?: string;
  published: boolean;
  createdAt: string;
}

export interface DocumentItem {
  id: string;
  title: string;
  description: string;
  fileUrl: string;
  fileType: string;
  category: string;
  published: boolean;
  createdAt: string;
}

export interface ZoneLocality {
  id: string;
  province: 'Sud-Kivu' | 'Nord-Kivu' | 'Autre';
  name: string;
  role: string;
  notes: string;
  active: boolean;
}

export interface ContactMessage {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  organization?: string;
  requestType: 'partenariat' | 'information' | 'presse' | 'orientation' | 'autre';
  subject: string;
  message: string;
  status: 'nouveau' | 'lu' | 'traite' | 'archive';
  createdAt: string;
}

export interface NewsletterSubscriber {
  id: string;
  email: string;
  fullName?: string;
  consent: boolean;
  status: 'actif' | 'desinscrit';
  unsubscribeToken: string;
  subscribedAt: string;
  unsubscribedAt?: string;
}

export type NewsletterTemplateStyle = 'classique_osef' | 'journal_hebdo' | 'magazine_alterne';

export interface NewsletterCampaign {
  id: string;
  templateStyle?: NewsletterTemplateStyle;
  editionLabel: string;
  subject: string;
  preheader: string;
  heroImageUrl: string;
  greeting: string;
  introText: string;
  mainTitle: string;
  mainBody: string;
  featuredArticleIds: string[];
  ctaLabel: string;
  ctaUrl: string;
  footerNote: string;
  status: 'brouillon' | 'programme' | 'envoye';
  scheduledFor?: string;
  weeklyRecurrence?: 'aucune' | 'hebdomadaire';
  lastScheduleError?: string;
  publicBaseUrl?: string;
  sentCount: number;
  failedCount: number;
  createdAt: string;
  updatedAt: string;
  sentAt?: string;
}

export interface IntegrationConnectorStatus {
  facebookConfigured: boolean;
  facebookPageIdHint?: string;
  linkedinConfigured: boolean;
  linkedinUrnHint?: string;
  webhookConfigured: boolean;
  smtpConfigured: boolean;
  smtpHostHint?: string;
  smtpFromHint?: string;
  resendConfigured: boolean;
}

export interface ActivityLogEntry {
  id: string;
  actorEmail: string;
  action: string;
  entityType: string;
  entityLabel: string;
  createdAt: string;
}

export interface PublicSiteData {
  settings: SiteSettings;
  institutionalSections: InstitutionalSection[];
  domains: InterventionDomain[];
  categories: CategoryItem[];
  projects: ProjectItem[];
  articles: ArticleItem[];
  partners: PartnerItem[];
  gallery: GalleryItem[];
  documents: DocumentItem[];
  zones: ZoneLocality[];
}

export interface AdminDashboardStats {
  projectsCount: number;
  projectsByStatus: Record<ProjectStatus, number>;
  articlesCount: number;
  totalArticleViews?: number;
  partnersCount: number;
  messagesCount: number;
  unreadMessagesCount: number;
  subscribersCount: number;
  activeSubscribersCount: number;
  galleryCount: number;
  documentsCount: number;
  recentActivity: ActivityLogEntry[];
}

export interface MediaLibraryAsset {
  id: string;
  fileName: string;
  url: string;
  source: 'officiel' | 'institutionnel' | 'importe';
  sizeBytes: number;
  extension: string;
  usages: string[];
}
