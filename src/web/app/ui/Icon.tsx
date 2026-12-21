import {
  Activity,
  ArrowRight,
  BookOpen,
  Bot,
  Calendar,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  Check,
  CircleCheck,
  CircleQuestionMark,
  Copy,
  Dumbbell,
  FileText,
  Folder,
  FolderOpen,
  GraduationCap,
  Info,
  Languages,
  Laptop,
  LayoutGrid,
  MessageCircle,
  Monitor,
  Moon,
  Palette,
  Plus,
  Receipt,
  Settings,
  Share2,
  Smartphone,
  Sparkles,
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
  "arrow-right": ArrowRight,
  book: BookOpen,
  bot: Bot,
  calendar: Calendar,
  check: Check,
  "check-circle": CircleCheck,
  "chef-hat": ChefHat,
  "chevron-left": ChevronLeft,
  "chevron-right": ChevronRight,
  close: X,
  copy: Copy,
  dumbbell: Dumbbell,
  file: FileText,
  folder: Folder,
  "folder-open": FolderOpen,
  "graduation-cap": GraduationCap,
  grid: LayoutGrid,
  help: CircleQuestionMark,
  info: Info,
  languages: Languages,
  laptop: Laptop,
  message: MessageCircle,
  monitor: Monitor,
  moon: Moon,
  palette: Palette,
  plus: Plus,
  receipt: Receipt,
  settings: Settings,
  share: Share2,
  smartphone: Smartphone,
  sparkles: Sparkles,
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
