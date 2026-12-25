const { z } = require('zod');

// ---------- reusable field helpers ----------
// Optional text: '' / null -> null, undefined stays undefined (so partial updates do not wipe fields)
const text = (max = 500) =>
  z
    .string()
    .trim()
    .max(max, `Must be at most ${max} characters`)
    .nullish()
    .transform((v) => (v === undefined ? undefined : v === null || v === '' ? null : v));

const required = (label, max = 200) =>
  z.string({ required_error: `${label} is required` }).trim().min(1, `${label} is required`).max(max, `Must be at most ${max} characters`);

const emailRequired = z.string({ required_error: 'Email is required' }).trim().toLowerCase().email('Enter a valid email address').max(200);
const emailOptional = z
  .union([z.literal(''), z.string().trim().toLowerCase().email('Enter a valid email address').max(200)])
  .nullish()
  .transform((v) => (v === undefined ? undefined : v === null || v === '' ? null : v));

const phone = z
  .string()
  .trim()
  .max(30)
  .regex(/^[0-9+()\-\s.]*$/, 'Phone may contain digits, spaces, + ( ) - only')
  .nullish()
  .transform((v) => (v === undefined ? undefined : v === null || v === '' ? null : v));

const website = z
  .string()
  .trim()
  .max(200)
  .nullish()
  .refine((v) => !v || /^(https?:\/\/)?([\w-]+\.)+[\w-]{2,}(\/.*)?$/i.test(v), 'Enter a valid website URL')
  .transform((v) => (v === undefined ? undefined : v === null || v === '' ? null : v));

const dateReq = z.coerce.date({ errorMap: () => ({ message: 'Enter a valid date' }) });
const dateOpt = z.preprocess(
  (v) => (v === '' || v === null ? null : v),
  z.coerce.date({ errorMap: () => ({ message: 'Enter a valid date' }) }).nullable().optional()
);

const uuid = z.string().uuid('Invalid id');
const uuidOpt = z.preprocess((v) => (v === '' ? null : v), z.string().uuid('Invalid id').nullable().optional());

const decimalOpt = z.preprocess(
  (v) => (v === '' || v === null ? null : v),
  z.coerce.number({ invalid_type_error: 'Enter a valid number' }).nonnegative('Must not be negative').max(9999999999).nullable().optional()
);

// ---------- enums ----------
const Role = z.enum(['ADMIN', 'EMPLOYEE']);
const ClientStatus = z.enum(['ACTIVE', 'ARCHIVED']);
const EnquiryStatus = z.enum(['NEW', 'CONTACTED', 'FOLLOW_UP_REQUIRED', 'CONFIRMED', 'REJECTED']);
const EnquirySource = z.enum(['WEBSITE', 'REFERRAL', 'SOCIAL_MEDIA', 'EMAIL', 'PHONE', 'OTHER']);
const FollowUpStatus = z.enum(['PENDING', 'COMPLETED', 'CANCELLED']);
const CommunicationMethod = z.enum(['PHONE', 'EMAIL', 'MEETING', 'VIDEO_CALL', 'MESSAGE', 'OTHER']);
const ProjectStatus = z.enum(['PLANNING', 'IN_PROGRESS', 'UNDER_REVIEW', 'COMPLETED', 'ON_HOLD']);
const Priority = z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);
const MilestoneStatus = z.enum(['PENDING', 'IN_PROGRESS', 'COMPLETED']);
const TaskStatus = z.enum(['TODO', 'IN_PROGRESS', 'COMPLETED']);

// ---------- auth / users ----------
const passwordRule = z
  .string({ required_error: 'Password is required' })
  .min(8, 'Password must be at least 8 characters')
  .max(100)
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/[0-9]/, 'Password must contain a number');

const loginSchema = z.object({ email: emailRequired, password: z.string().min(1, 'Password is required') });
const changePasswordSchema = z.object({ currentPassword: z.string().min(1, 'Current password is required'), newPassword: passwordRule });
const updateProfileSchema = z.object({ name: required('Name', 100) });
const createUserSchema = z.object({ name: required('Name', 100), email: emailRequired, password: passwordRule, role: Role.default('EMPLOYEE') });
const updateUserSchema = z.object({
  name: required('Name', 100).optional(),
  role: Role.optional(),
  isActive: z.boolean().optional(),
  password: passwordRule.optional(),
});

// ---------- clients ----------
const clientBase = z.object({
  companyName: required('Company name'),
  contactPerson: required('Contact person', 150),
  email: emailRequired,
  phone,
  website,
  address: text(300),
  location: text(150),
  serviceRequirements: text(2000),
  notes: text(4000),
});
const createClientSchema = clientBase;
const updateClientSchema = clientBase.partial();

// ---------- enquiries ----------
const enquiryBase = z.object({
  title: required('Enquiry title', 200),
  companyName: required('Company name'),
  contactPerson: required('Contact person', 150),
  email: emailRequired,
  phone,
  serviceCategoryId: uuidOpt,
  source: EnquirySource.default('WEBSITE'),
  enquiryDate: dateOpt,
  description: text(4000),
  status: EnquiryStatus.default('NEW'),
});
const createEnquirySchema = enquiryBase;
const updateEnquirySchema = enquiryBase.partial();
const convertEnquirySchema = z.object({
  linkToClientId: uuid.optional(),
  forceCreate: z.boolean().optional(),
});

// ---------- follow-ups ----------
const followUpBase = z.object({
  clientId: uuidOpt,
  enquiryId: uuidOpt,
  followUpDate: dateReq,
  notes: required('Discussion notes', 4000),
  method: CommunicationMethod.default('PHONE'),
  nextAction: text(500),
  status: FollowUpStatus.default('PENDING'),
});
const createFollowUpSchema = followUpBase;
const updateFollowUpSchema = followUpBase.partial();
const completeFollowUpSchema = z.object({
  notes: text(4000),
  next: z
    .object({
      followUpDate: dateReq,
      notes: required('Next follow-up notes', 4000),
      method: CommunicationMethod.default('PHONE'),
      nextAction: text(500),
    })
    .optional(),
});

// ---------- projects ----------
const projectBase = z.object({
  title: required('Project title', 200),
  clientId: uuid,
  serviceCategoryId: uuidOpt,
  scope: text(4000),
  description: text(4000),
  startDate: dateOpt,
  deadline: dateOpt,
  priority: Priority.default('MEDIUM'),
  status: ProjectStatus.default('PLANNING'),
  budget: decimalOpt,
});
const createProjectSchema = projectBase;
const updateProjectSchema = projectBase.partial();

// ---------- milestones & tasks ----------
const milestoneBase = z.object({
  title: required('Milestone title', 200),
  description: text(2000),
  dueDate: dateOpt,
  status: MilestoneStatus.default('PENDING'),
});
const createMilestoneSchema = milestoneBase;
const updateMilestoneSchema = milestoneBase.partial();

const taskBase = z.object({
  projectId: uuid,
  milestoneId: uuidOpt,
  title: required('Task title', 200),
  description: text(2000),
  assignedToId: uuidOpt,
  dueDate: dateOpt,
  priority: Priority.default('MEDIUM'),
  status: TaskStatus.default('TODO'),
});
const createTaskSchema = taskBase;
const updateTaskSchema = taskBase.omit({ projectId: true }).partial();
const taskStatusSchema = z.object({ status: TaskStatus });

// ---------- documents ----------
const uploadDocumentSchema = z.object({ category: text(60) });

// ---------- service categories ----------
const serviceCategorySchema = z.object({ name: required('Name', 100) });

module.exports = {
  loginSchema,
  changePasswordSchema,
  updateProfileSchema,
  createUserSchema,
  updateUserSchema,
  createClientSchema,
  updateClientSchema,
  createEnquirySchema,
  updateEnquirySchema,
  convertEnquirySchema,
  createFollowUpSchema,
  updateFollowUpSchema,
  completeFollowUpSchema,
  createProjectSchema,
  updateProjectSchema,
  createMilestoneSchema,
  updateMilestoneSchema,
  createTaskSchema,
  updateTaskSchema,
  taskStatusSchema,
  uploadDocumentSchema,
  serviceCategorySchema,
  enums: { Role, ClientStatus, EnquiryStatus, EnquirySource, FollowUpStatus, CommunicationMethod, ProjectStatus, Priority, MilestoneStatus, TaskStatus },
};
