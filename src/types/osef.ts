export type UserRole = 'super_admin' | 'admin' | 'comm_manager' | 'editor';

export interface AdminUserPublic {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  active: boolean;
  approvalStatus?: 'active' | 'pending_approval' | 'invited';
  requestNote?: string;
  createdAt: string;
  lastLoginAt?: string;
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
  platform: 'facebook' | 'linkedin' | 'twitter' | 'whatsapp' | 'webhook';
  mode: 'auto_api' | 'manuel';
  dispatchedAt: string;
  note?: string;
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
  publishedAt: string;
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
