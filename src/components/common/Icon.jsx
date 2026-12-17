import { memo } from 'react';
import {
  AppWindow,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Compass,
  Copy,
  Eye,
  Grid3x3,
  Heart,
  House,
  IdCard,
  Inbox,
  Layers,
  LayoutDashboard,
  LayoutTemplate,
  ListFilter,
  Loader,
  Menu,
  MessageSquare,
  Moon,
  MousePointerClick,
  Puzzle,
  RotateCcw,
  Scale,
  Search,
  SearchX,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Tag,
  TextCursorInput,
  TriangleAlert,
  User,
  X,
  Zap,
  Code,
  Calendar,
  Plus,
  Trash2,
  Pencil,
  Download,
  Upload,
  Monitor,
  Smartphone,
  CopyPlus,
  SquarePen,
  FileJson,
} from 'lucide-react';

/**
 * The app's single icon registry (Lucide, tree-shaken: only these are bundled).
 * Components and data refer to icons by name, never by import.
 */
const ICONS = {
  // UI
  search: Search,
  searchX: SearchX,
  sun: Sun,
  moon: Moon,
  menu: Menu,
  close: X,
  arrowRight: ArrowRight,
  arrowLeft: ArrowLeft,
  copy: Copy,
  check: Check,
  heart: Heart,
  layers: Layers,
  zap: Zap,
  shield: ShieldCheck,
  sliders: SlidersHorizontal,
  code: Code,
  eye: Eye,
  filter: ListFilter,
  refresh: RotateCcw,
  alert: TriangleAlert,
  inbox: Inbox,
  home: House,
  tag: Tag,
  user: User,
  scale: Scale,
  calendar: Calendar,
  plus: Plus,
  trash: Trash2,
  edit: Pencil,
  download: Download,
  upload: Upload,
  monitor: Monitor,
  phone: Smartphone,
  duplicate: CopyPlus,
  studio: SquarePen,
  fileJson: FileJson,
  chevronDown: ChevronDown,
  chevronLeft: ChevronLeft,
  chevronRight: ChevronRight,
  chevronsLeft: ChevronsLeft,
  chevronsRight: ChevronsRight,
  // Categories
  buttons: MousePointerClick,
  cards: IdCard,
  navigation: Compass,
  forms: TextCursorInput,
  loaders: Loader,
  modals: AppWindow,
  tooltips: MessageSquare,
  background: Grid3x3,
  animations: Sparkles,
  layouts: LayoutTemplate,
  dashboards: LayoutDashboard,
  advanced: Puzzle,
};

function Icon({ name, size = 20, className, title, filled = false }) {
  const Glyph = ICONS[name];
  if (!Glyph) return null;

  return (
    <Glyph
      size={size}
      strokeWidth={1.8}
      className={className}
      fill={filled ? 'currentColor' : 'none'}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    />
  );
}

export default memo(Icon);
