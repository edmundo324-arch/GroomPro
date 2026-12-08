import labels from './settings-search-labels.json';
const {sections:sectionLabels,fields:formFields}=labels;
import {moduleFields} from './module-field-index';
export type SettingsSearchEntry = {
  path: string[];
  title: string;
  description: string;
  keywords: string;
  access?: 'admin' | 'manager' | 'platform' | 'owner';
  aliases?: string[];
  showAccessHint?: boolean;
  anchor?: string;
  field?: string;
  steps?: string[];
};

export const preparedImportLabels = {
  heading: 'Prepared data from the local site',
  scope: 'Load',
  addresses: 'Demo customer addresses only',
  check: 'Check prepared data',
  load: 'Load prepared data',
  upload: 'Choose Related Files',
};

const sections: Record<string, [label: string, description: string, keywords: string]> = {
 'workflow/care-instructions':['Seven-stage care','Edit your shop’s care practices and customer explanations for each stage.','seven step stages acclimation prep chillax splash drying hairdo instructions'],
 'workflow/helpful-hints':['Helpful hints','Show or hide floating field explanations.','help hints question marks popup tooltip explanations highlight color colour'],
  'visual-layouts': ['Visual module settings', 'Preview and customize how PoodleMeIn screens are arranged and labeled.', 'layout labels colors preview customize module layouts'],
  workflow: ['Calendar & workflow', 'Find appointment appearance, booking rules, and ticket layout.', 'calendar appointment workflow employee appearance customization my appearance personalization'],
  'workflow/appearance': ['Appointment appearance', 'Choose, arrange and emphasize appointment details; set shared colors, borders and gradients.', 'status service colors colours contrast factory reset manufacturer colors gradient strength copy appearance border thickness arrival order number priority appointment content details fields visible hide show schedule time bold reorder line'],
  'workflow/popup': ['Popup content', 'Choose the details shown in a Calendar appointment preview and put them in order.', 'hover popup pet weight breed VIP preview arrival order priority scheduled time position bold'],
  'workflow/ticket-layout': ['POS ticket layout', 'Arrange the existing ticket controls and tabs for desktop and phone.', 'ticket tabs mobile placement'],
  'workflow/pet-colors': ['Family pet colors','Preview and restore the family palette for each view.','pastel tint pet tabs notes VIP profile purchase history calendar appointment blocks POS line items'],
  'workflow/profiles': ['Customer / Pet profiles', 'Choose whether Show Inactive starts checked for pets.', 'inactive pets visibility Customer Permanent Notes Pet Permanent Notes Today’s Grooming Notes'],
  'workflow/booking': ['Booking rules', 'Set appointment timing and nearby appointment warnings.', 'same time add up time default appointment timing rebook scheduling warning warning days missing veterinarian'],
  'workflow/schedule-editor': ['Schedule Editor', 'Choose Month Day Year or YYYY-MM-DD for schedule editor dates.', 'schedule employee date format military ISO month day year header day off unavailable'],
  'workflow/calendar-preferences': ['Calendar lanes and devices', 'Set lane order and how employee column widths are remembered.', 'column width fit all 100 px 100 pixels unassigned other reorder employees assets device preferences'],
  'workflow/business-hours-rule': ['Business hours rule', 'Choose whether appointments must start during business hours.', 'outside business hours warning opening closing'],
  'workflow/whiteboard': ['Whiteboard', 'Choose whether the bather also handles prep or drying.', 'prep bath dry assignment bath team bather also prepares bather also dries'],
  'workflow/authorization': ['PIN & approvals', 'Choose when employee PINs and commission approvals are required.', 'security permissions inactivity second PIN per protected action commission qualification'],
  'workflow/billing': ['VIP billing', 'Choose which weekly or monthly billing dates are offered when enrolling a dog.', 'membership billing weekday'],
  locations: ['Locations & hours', 'Find business locations, hours, and customer sharing.', 'shop address schedule holiday'],
  'locations/hours': ['Operating hours', 'Set business hours for the selected location.', 'open close opening closing holiday schedule holidays special hours'],
  'locations/locations': ['Locations', 'Choose or add a business location.', 'store address add location'],
  'locations/sharing': ['Customer sharing', 'Choose how customer records are shared between locations.', 'client location access'],
  'sales-tax': ['Sales Tax', 'Set the tax percentage for open tickets.', 'tax taxes percentage automatic sales tax'],
  payroll: ['Payroll', 'Prepare individual or shared employee pay methods.', 'payroll hourly salary commission employee pay method'],
  pricing: ['Pricing', 'Adjust base service and package prices or set a price rule for a location.', 'rates bulk price markup discount'],
  breeds: ['Breeds', 'Manage breed records and their grooming defaults.', 'breed dog default package'],
  categories: ['Service categories', 'Manage categories used for services and employee qualifications.', 'job title employee categories grooming instructions quick picks body ears tail tbf'],
  rewards: ['Rewards', 'Manage referral credit and customer rewards.', 'loyalty referral credit dollars points'],
  'communications/marketing': ['Marketing limits', 'Open Marketing limits settings.', 'marketing limits'],
  'communications/conversations': ['Conversations', 'Open Conversations settings.', 'conversations'],
  'communications/rules': ['Custom automatic rules', 'Open Custom automatic rules settings.', 'custom automatic rules'],
  'communications/templates': ['Message templates', 'Open Message templates settings.', 'message templates'],
  'communications/heyrosie': ['HeyRosie', 'Open HeyRosie settings.', 'heyrosie'],
  'communications/automatic': ['Automatic appointment messages', 'Open Automatic appointment messages settings.', 'automatic appointment messages'],
  'communications/pickup': ['Ready for Pickup', 'Open Ready for Pickup settings.', 'ready for pickup'],
  'communications/changes': ['Changes and cancellations', 'Open Changes and cancellations settings.', 'changes and cancellations'],
  'communications/rebooking': ['Rebooking invitations', 'Open Rebooking invitations settings.', 'rebooking invitations'],
  'communications/reviews': ['Review requests', 'Open Review requests settings.', 'review requests'],
  'communications/reports': ['Report cards', 'Open Report cards settings.', 'report cards'],
  'communications/birthdays': ['Birthdays', 'Open Birthdays settings.', 'birthdays'],
  'communications/vaccinations': ['Vaccination reminders', 'Open Vaccination reminders settings.', 'vaccination reminders'],
  'communications/prepaid': ['Prepaid packages', 'Open Prepaid packages settings.', 'prepaid packages'],
  'communications/replies': ['Appointment replies', 'Open Appointment replies settings.', 'appointment replies'],
  'rewards/account': ['Points and fees', 'Open Points and fees settings.', 'points and fees'],
  'rewards/referrals': ['Refer-A-Friend', 'Open Refer-A-Friend settings.', 'refer-a-friend'],
  'rewards/promotions': ['Discounts and promotions', 'Open Discounts and promotions settings.', 'discounts and promotions'],
  'rewards/stored-value': ['Stored value', 'Open Stored value settings.', 'stored value'],
  'rewards/portal': ['Customer portal', 'Open Customer portal settings.', 'customer portal'],
  communications: ['Communications', 'Manage the HeyRosie connection and its settings.', 'rosie phone integration'],
  data: ['Data & integrations', 'Find file imports, the 123Pet connection, and the starter library.', 'migration data upload'],
  'data/imports': ['Import & migration', 'Stage and review files or open the prepared data loader.', 'data migration files'],
  'data/123pet': ['123Pet connection', 'Configure the connection between PoodleMeIn and 123Pet.', 'daysmart connector sync'],
  'data/library': ['Starter library', 'Browse available starter packages.', 'catalog starter grooming package'],
  'administration/devices': ['Device access', 'Choose how the owner verifies additional devices.', 'device verification email password owner'],
  administration: ['Access & subscription', 'Find business access settings and subscription plans.', 'roles permissions plans'],
  'administration/access': ['Platform access', 'View feature availability and manage role access.', 'security administrator developer permissions turn business modules on off business personalization'],
  'administration/subscription': ['Subscription', 'View plans and included features. Developers and Owners can configure plans.', 'upgrade plan pricing texting calling'],
};

const businessOnly = new Set(['ticket-layout', 'schedule-editor', 'pet-colors', 'profiles', 'booking', 'calendar-preferences', 'business-hours-rule', 'whiteboard', 'authorization', 'billing']);
const importPath = ['data', 'imports'];
const ticketPath = ['workflow', 'ticket-layout'];
for(const [path,title] of Object.entries(sectionLabels)){
 if(!sections[path])sections[path]=[title,'Open '+title+' settings.',title];
}
export const settingsSearchEntries: SettingsSearchEntry[] = [
  {path:['workflow','authorization'], title:'PIN timeout after inactivity', description:'Set how many minutes of inactivity pass before staff enter a PIN again.', keywords:'pin idle lock screen timer duration how long before asking for a pin minutes timeout automatic log out', aliases:['pin','pin timeout','inactivity','idle timeout'], access:'admin', showAccessHint:true, anchor:'employee-pin-timeout', steps:['Inactivity minutes']},
  {path:['communications','pickup'], title:'Ready for Pickup Reminder Interval', description:'Choose a timed reminder or wait until another appointment is marked ready.', keywords:'ready for pick-up pickup notices popup pop up frequency snooze repeat notification minutes', access:'manager', anchor:'pickup-reminder-interval', aliases:['ready for pickup','ready for pick up'], steps:['Ready for Pickup Reminder Interval']},
 {path:['payroll'],title:'Payroll Setup',description:'Choose individual employee pay methods or one shared method. Payroll payments and tax filings are not connected.',keywords:'payroll hourly commission salary whichever higher employee pay method business common shared',access:'manager',anchor:'payroll-setup',steps:['Payroll Setup']},
 {path:['rewards','promotions'],title:'Discounts & promotions',description:'Create percent or dollar offers and choose eligible customers and items.',keywords:'discount coupon promotion military VIP percent dollar best largest offer',access:'manager',anchor:'promotion-settings',steps:['Discounts & promotions']},

 {path:['communications','automatic'],title:'Automatic appointment messages',description:'Choose confirmation schedules, message channels and fee-reminder wording.',keywords:'automatic confirmation request reminders attendance days morning sms email cancellation fee vaccination vaccine expiration eight weeks reminder wording review request feedback closing review link birthday birthdays leap year prepaid reminders',access:'manager'},
 {path:['communications','templates'],title:'Message templates',description:'Save reusable SMS and email wording for Messaging.',keywords:'message templates sms email saved wording automatic details',access:'manager'},
 {path:['categories'],title:'Grooming quick picks',description:'Manage reusable grooming instructions.',keywords:'quick picks grooming body ears tail face tbf special notes',access:'manager'},
 {path:['data','imports'],title:'Export business records',description:'Download readable linked records for another provider.',keywords:'export download data portable migrate leave',access:'admin'},
  {
    path: ['sales-tax'], title: 'Sales Tax',
    description: 'Set the sales tax percentage and calculate tax automatically on open POS tickets.',
    keywords: 'tax taxes sales tax rate automatic tax taxable checkout',
    access: 'admin', anchor: 'sales-tax', steps: ['Sales Tax'],
  },
  {
    path: ticketPath, title: 'POS header colors',
    description: 'Use the ticket’s configured color in its header or restore the neutral header.',
    keywords: 'ticket title bar header colour neutral appearance color',
    access: 'admin', anchor: 'pos-header-colors', steps: ['Use ticket colors in the POS header'],
  },
  {
    path: ticketPath, title: 'Package item deletion',
    description: 'Choose whether PoodleMeIn asks about the discount when staff remove a service from a package.',
    keywords: 'package remove delete service keep price keep discount remove discount',
    access: 'admin', anchor: 'pos-package-deletion', steps: ['Package item deletion'],
  },
  {
    path: ticketPath, title: 'Planned employee assignments',
    description: 'Choose whether planned employees are assigned per dog or per package.',
    keywords: 'individual package assignments planned groomer bather per pet dog employee',
    access: 'admin', anchor: 'pos-package-assignment', steps: ['Assignment and tax defaults'],
  },
  {
    path: ticketPath, title: 'POS pet icon library',
    description: 'Choose which indicators appear next to each pet and customize their symbols and colors.',
    keywords: 'VIP eligibility member assessed ineligible sales conversation badges icons handling veterinarian grooming notes',
    access: 'admin', anchor: 'pos-pet-icons', steps: ['POS pet icon library'],
  },
  {
    path: ticketPath, title: 'Calendar coverage ranges',
    description: 'Choose which date ranges managers can use in Assign Unassigned.',
    keywords: 'find coverage called in sick unassigned assignments reassign employee calendar date week month all upcoming',
    access: 'admin', anchor: 'calendar-coverage-ranges', steps: ['Calendar coverage ranges'],
  },
  {
    path: ticketPath, title: 'Open ticket visibility',
    description: 'Choose when an open POS ticket follows you between modules.',
    keywords: 'Follow Calendar Tickets Keep Ticket in View hide show POS Map Day Week list grid',
    access: 'admin', anchor: 'open-ticket-visibility', steps: ['Open ticket visibility'],
  },
  {
    path: ticketPath, title: 'Calendar heading and New POS Ticket button',
    description: 'Show or hide the Calendar heading and New POS Ticket button.',
    keywords: 'new appointment button create POS ticket show hide calendar header',
    access: 'admin', anchor: 'calendar-controls', steps: ['Calendar controls'],
  },
  {
    path: ticketPath, title: 'Calendar sidebar',
    description: 'Show the three-month sidebar and choose which shortcuts it contains.',
    keywords: 'three month calendar sidebar collapse left panel navigation',
    access: 'admin', anchor: 'calendar-sidebar', steps: ['Calendar sidebar'],
  },
  {
    path:['rewards','account'], title: 'No-Show Fee',
    description: 'Set the fee used when a ticket is marked no-show.',
    keywords: 'no show cancel missed appointment fee charge',
    access: 'manager', anchor: 'no-show-fee', steps: ['Customer Account & Secret Rewards', 'No-Show Fee'],
  },
  {
    path: ['administration','devices'], title: 'Device access',
    description: 'Choose owner email-code or password verification for additional devices.',
    keywords: 'owner email code password device tablet phone PC PIN login verification',
    access: 'admin', anchor: 'device-access', steps: ['Device access'],
  },
  {
    path:['rewards','portal'], title: 'Customer portal & cancellation notice',
    description: 'Choose online booking approval, available services, and the cancellation notice customers receive.',
    keywords: 'online booking automatic review available portal customer link cancellation cancel notice hours days warning minimum lead time interval spacing start times website embed widget iframe booking link branding logo button color welcome message online booking classes bulk enable self-service full-wash bath grooming brush out unfinished abandoned vaccination vaccine rabies expiry expiration required records',
    access: 'manager', anchor: 'customer-portal', steps: ['Customer Account & Secret Rewards', 'Customer portal & cancellation notice'],
  },
  {
    path:['rewards','account'], title: 'Reward Points per $1 Spent',
    description: 'Set how many reward points customers earn per dollar spent.',
    keywords: 'loyalty points per dollar reward rate secret rewards',
    access: 'manager', anchor: 'reward-points-rate', steps: ['Customer Account & Secret Rewards', 'Reward Points per $1 Spent'],
  },
  {
    path:['rewards','referrals'], title: 'Refer-A-Friend',
    description: 'Choose separate rewards for each customer and the portal invitation wording.',
    keywords: 'referrals new customer first groom credit refer a friend referral reward give get free product service addon portal invitation',
    anchor: 'customer-referral-credit', steps: ['Refer-A-Friend'],
  },
  {
    path: ['administration', 'access'], title: 'Product name',
    description: 'Change the PoodleMeIn name displayed in the app header.',
    keywords: 'rename groompro branding brand displayed business app name logo',
    access: 'owner', anchor: 'product-name', steps: ['Product name'],
  },
  {
    path: ['administration', 'subscription'], title: 'Create business',
    description: 'Set up a business, its first location, and its owner’s sign-in.',
    keywords: 'create pilot business tenant new add business access controls platform access',
    aliases: ['new', 'new tenant', 'new business'],
    access: 'platform', anchor: 'create-pilot-business', steps: ['PoodleMeIn platform access controls', 'Create business'],
  },
  {
    path: ['administration', 'subscription'], title: 'PoodleMeIn platform access controls',
    description: 'See your current business, open another business, or manage business and employee access.',
    keywords: 'business access control controls platform owner developer manage tenant switch open business back to groompro return home developer workspace',
    access: 'platform', anchor: 'platform-business-controls', steps: ['PoodleMeIn platform access controls'],
  },
  {
    path: importPath, title: 'Upload customer, pet, or appointment files',
    description: 'Stage a file for review before importing. This upload uses your private import secret.',
    keywords: 'import customers upload CSV Excel XLSX move from 123Pet choose related files client list pet appointment',
    access: 'manager', anchor: 'import-files', steps: [preparedImportLabels.upload],
  },
  {
    path: importPath, title: preparedImportLabels.addresses,
    description: 'Fill completely blank demo addresses after a successful check.',
    keywords: 'prepared data demo customer addresses test customers check prepared data load prepared data',
    access: 'admin', anchor: 'prepared-data-scope',
    steps: [preparedImportLabels.heading, preparedImportLabels.scope + ' → ' + preparedImportLabels.addresses, preparedImportLabels.check, preparedImportLabels.load],
  },
  {path:['administration','subscription'],title:'Monthly add-ons',description:'Add an individual module to your current subscription or review its monthly price.',keywords:'per module pricing individual modules add ons recurring subscription monthly charges add campaign builder',access:'admin',anchor:'monthly-addons'},
  ...Object.entries(sections).map(([key, [title, description, keywords]]): SettingsSearchEntry => {
    const path = key.split('/');
    const access = key === 'workflow/care-instructions' || key === 'payroll' ? 'manager' : key === 'data/123pet' ? 'platform' : key === 'data/imports' ? 'manager' : businessOnly.has(path[1]) && path[0] === 'workflow' ? 'admin' : undefined;
    return { path, title, description, keywords, access };
  }),
];

export function settingsResultKey(entry: SettingsSearchEntry) {
  return JSON.stringify([entry.path, entry.title]);
}

export function settingsBreadcrumb(entry: SettingsSearchEntry) {
  return ['Settings', ...entry.path.map((_, index) => sections[entry.path.slice(0, index + 1).join('/')]?.[0]||entry.path[index]), ...(entry.steps || [])].join(' → ');
}

const terms = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

function indexedField(path:string[],title:string):SettingsSearchEntry {
 const restricted=settingsSearchEntries.find(entry=>!entry.anchor&&entry.path.join('/')===path.join('/')&&entry.access);
 return {path,title,field:title,description:'',keywords:title,steps:[title],access:restricted?.access};
}
const fieldEntries=[
 ...moduleFields.filter(f=>f.settingsPath&&sections[f.settingsPath.join('/')]).map(f=>indexedField(f.settingsPath!,f.name)),
 ...Object.entries(formFields).filter(([path])=>sections[path]).flatMap(([path,names])=>names.map(name=>indexedField(path.split('/'),name)))
];
export function findSettings(query: string, role?: string, mounted:SettingsSearchEntry[]=[], catalog:{code?:string;name?:string}[]=[]) {
  const normalized = terms(query);
  if (!normalized) return [];
  const platform = role === 'PLATFORM_OWNER' || role === 'DEVELOPER';
  const admin = platform || role === 'ADMIN';
  const unique=new Map<string,SettingsSearchEntry>();
  const capabilities:SettingsSearchEntry[]=catalog.flatMap(f=>f.code&&f.name?[{path:['administration','access'],title:f.name,description:'Review business access to '+f.name+'.',keywords:'feature module capability '+f.code,anchor:'feature-'+f.code,access:'admin'}]:[]);
  for(const entry of [...fieldEntries,...mounted,...settingsSearchEntries,...capabilities]){
    const key=settingsResultKey(entry);
    if(!unique.get(key)?.anchor)unique.set(key,entry);
  }
  return [...unique.values()].flatMap(entry => {
    if (role && entry.access && !entry.showAccessHint && !(entry.access === 'owner' ? role === 'PLATFORM_OWNER' : entry.access === 'platform' ? platform : admin || entry.access === 'manager' && role === 'MANAGER')) return [];
    const title = terms(entry.title), keywords = terms(entry.keywords);
    const haystack = [title, keywords, terms(entry.description), terms(settingsBreadcrumb(entry))].join(' ');
    if (!normalized.split(' ').every(word => haystack.includes(word))) return [];
    const exactShortcut=entry.aliases?.includes(normalized);
    const score = (exactShortcut ? 20 : 0) + (title === normalized ? 8 : 0) + (title.includes(normalized) ? 4 : 0) + (keywords.includes(normalized) ? 2 : 0) + entry.path.length;
    return [{ entry, score }];
  }).sort((a, b) => b.score - a.score).map(({ entry }) => entry);
}
