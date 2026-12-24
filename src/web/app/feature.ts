import type { EngineName } from "../../shared/engine-port.ts";
import type { ComponentType, ReactNode } from "react";
import type { Agent, AgentLayout } from "../../shared/agents.ts";
import type { TextRef, Values } from "./i18n/define.ts";
import type { IconName } from "./ui/Icon.tsx";

export interface PageProps {
  // The part of the address after the feature's path, such as "/abc" for "/agents/abc". "/" for none.
  readonly rest: string;
}

// What a tab or a side list of the agent page receives.
export interface AgentViewProps {
  readonly agent: Agent;
  // What the agent's folder holds. Null while it loads.
  readonly layout: AgentLayout | null;
  // The part of the address after the tab, such as "/abc" for "/agents/<id>/chat/abc". "/" for none.
  readonly rest: string;
}

// A tab of the agent page, such as the chat or the panel. Its address is `/agents/<id>/<id of the tab>`.
export interface AgentTab {
  readonly id: string;
  // Where the tab goes on when the person comes back to it, as the part of the address after the tab,
  // such as "/abc" for the chat that was open. Without it, the tab opens at its start.
  readonly resume?: (agentId: string) => string;
  readonly label: TextRef;
  readonly icon: IconName;
  // Tabs sort by it. The first tab opens with the agent. The files tab has 30.
  readonly order: number;
  // Shows the tab only for some agents, by what their folder holds. Without it, every agent has the tab.
  readonly shows?: (layout: AgentLayout) => boolean;
  readonly Panel: ComponentType<AgentViewProps>;
}

// A list at the side of the agent page, such as the chats. It sits under the agent's name.
export interface AgentSide {
  readonly id: string;
  readonly order: number;
  readonly Panel: ComponentType<AgentViewProps>;
}

// What a feature knows about an agent for its tile and for the navigation.
export interface AgentBadge {
  readonly unread: number;
  // A chat of the agent waits for the person's answer.
  readonly needsYou: boolean;
  readonly working: boolean;
  // When the agent last did something, as an ISO time. The tile shows it when nothing is new.
  readonly lastActivityAt: string | null;
}

// What a feature adds to the agents screens. Fill it in the feature's own `index.tsx`.
export interface AgentExtension {
  readonly tabs?: readonly AgentTab[];
  readonly side?: readonly AgentSide[];
  // A hook that gives the badges of the agents, by agent id. It runs once for the whole app, so it
  // may use other hooks, such as `useEvent`.
  // Null while the feature does not know yet, so no tile says that an agent has no chats.
  readonly useBadges?: () => Readonly<Record<string, Partial<AgentBadge>>> | null;
  // After the person made a new agent: the address to open next, such as a chat with a prepared
  // prompt that finishes the agent. Null to let another feature answer, or the agent page open.
  readonly afterCreate?: (agent: Agent, purpose: string) => string | null;
  // Prepares a new chat with a text that the person finishes, and gives its address.
  readonly openChat?: (agentId: string, text: string) => string;
  // Says something about a folder before the person puts an agent in it, such as its backup.
  readonly FolderNote?: ComponentType<{ readonly folder: string }>;
  // Says how the backup of one agent is, in its settings.
  readonly BackupNote?: ComponentType<{ readonly agent: Agent }>;
}

// Something that is broken and needs the person: what happened, what to do, and the page that
// guides the fix. A part that the person never set up is not a problem.
export interface HealthProblem {
  readonly id: string;
  // The area of the settings page that it belongs to.
  readonly area: "ai" | "devices" | "backups" | "computer";
  // The AI that it is about, to show its logo.
  readonly engine?: EngineName;
  readonly title: TextRef;
  readonly text: TextRef;
  // The placeholders of the title and the text.
  readonly values?: Values;
  // The label of the button, and the page that it opens.
  readonly action: TextRef;
  readonly to: string;
}

// One web feature. List it in `src/web/features/index.ts`. A feature with `nav` gets a place in
// the navigation, sorted by `order`; a feature without one is reached by its address only. A
// feature that only adds to the agents screens (`agent`) needs no page of its own.
export type WebFeature = PageFeature | AgentOnlyFeature;

interface AgentOnlyFeature {
  readonly id: string;
  readonly useHealth?: undefined;
  readonly path?: undefined;
  readonly paths?: undefined;
  readonly Page?: undefined;
  readonly focus?: undefined;
  readonly ownHeader?: undefined;
  readonly Gate?: undefined;
  readonly Overlay?: undefined;
  readonly Side?: undefined;
  readonly nav?: undefined;
  readonly agent: AgentExtension;
}

interface PageFeature {
  readonly id: string;
  readonly path: string;
  // More addresses that the feature owns, such as "/agents" next to "/".
  readonly paths?: readonly string[];
  readonly Page: ComponentType<PageProps>;
  // Wraps the whole app, outside the event stream, such as the pairing screen that stands in for
  // the app until the device may use it. Gates nest in the order of the feature ids.
  readonly Gate?: ComponentType<{ readonly children: ReactNode }>;
  // The page fills the screen with no menu, such as the first-run setup.
  readonly focus?: boolean;
  // True where the page has its own header, which stands in for the logo on a phone.
  readonly ownHeader?: (rest: string) => boolean;
  // Always shown above the page, such as a prompt that any page may need.
  readonly Overlay?: ComponentType;
  // Under the menu at the side of a wide screen, such as whose Agent Hub this is.
  readonly Side?: ComponentType;
  // A hook that gives what is broken in this feature. It runs once for the whole app.
  readonly useHealth?: () => readonly HealthProblem[];
  readonly nav?: {
    readonly label: TextRef;
    readonly icon: IconName;
    readonly order: number;
    // A hook that gives a number to show on the navigation item, such as the unread chats. 0 hides it.
    readonly useCount?: () => number;
    // A hook that says whether the item shows a red mark, because something needs attention.
    readonly useAlert?: () => boolean;
  };
  readonly agent?: AgentExtension;
}
