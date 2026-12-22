import {
  Activity,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Bell,
  BookOpen,
  Bot,
  Brain,
  Calendar,
  Check,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleQuestionMark,
  Cloud,
  Copy,
  Download,
  Dumbbell,
  ExternalLink,
  FileCode,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Gem,
  GraduationCap,
  HardDrive,
  History,
  House,
  IdCard,
  Image,
  Info,
  Languages,
  LayoutDashboard,
  Laptop,
  LayoutGrid,
  MessageCircle,
  Monitor,
  Moon,
  Palette,
  Paperclip,
  Pencil,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Settings,
  Share2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Square,
  Sun,
  Trash,
  TriangleExclamationPoint,
  Wifi,
  WifiOff,
  X,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";

// The stroke icons of the app (Lucide, ISC licence). Add a name here to use a new icon; never use emoji.
const icons = {
  activity: Activity,
  "arrow-down": ArrowDown,
  "arrow-right": ArrowRight,
  "arrow-up": ArrowUp,
  book: BookOpen,
  bot: Bot,
  brain: Brain,
  calendar: Calendar,
  check: Check,
  "check-circle": CircleCheck,
  "chef-hat": ChefHat,
  "chevron-left": ChevronLeft,
  "chevron-right": ChevronRight,
  close: X,
  cloud: Cloud,
  copy: Copy,
  download: Download,
  drive: HardDrive,
  bell: Bell,
  dumbbell: Dumbbell,
  "external-link": ExternalLink,
  file: FileText,
  "file-code": FileCode,
  folder: Folder,
  "folder-open": FolderOpen,
  "folder-plus": FolderPlus,
  gem: Gem,
  "graduation-cap": GraduationCap,
  grid: LayoutGrid,
  help: CircleQuestionMark,
  history: History,
  home: House,
  "id-card": IdCard,
  image: Image,
  info: Info,
  languages: Languages,
  laptop: Laptop,
  message: MessageCircle,
  monitor: Monitor,
  moon: Moon,
  palette: Palette,
  panel: LayoutDashboard,
  paperclip: Paperclip,
  pencil: Pencil,
  plus: Plus,
  receipt: Receipt,
  refresh: RefreshCw,
  search: Search,
  settings: Settings,
  share: Share2,
  shield: ShieldCheck,
  sheet: FileSpreadsheet,
  smartphone: Smartphone,
  sparkles: Sparkles,
  stop: Square,
  sun: Sun,
  trash: Trash,
  warning: TriangleExclamationPoint,
  wifi: Wifi,
  "wifi-off": WifiOff,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof icons;
export const iconNames = Object.keys(icons) as IconName[];

export interface IconProps {
  readonly name: IconName;
  readonly size?: number;
  readonly className?: string;
  // A label makes the icon an image that a screen reader names. Without one it is decoration.
  readonly label?: string;
}

export function Icon({ name, size = 22, className, label }: IconProps): ReactNode {
  const Component = icons[name];
  return (
    <Component
      size={size}
      strokeWidth={2}
      className={className}
      {...(label === undefined ? { "aria-hidden": true } : { role: "img", "aria-label": label })}
    />
  );
}
