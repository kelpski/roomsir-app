import {
  Laptop, Gamepad2, Baby, Bike, Waves, Tent, Camera, Shirt, Briefcase, Sparkles, Package, Mountain, Plug, Music, Snowflake, Dumbbell, Umbrella,
  Bed, Coffee, Monitor, Projector, Speaker, Tablet, Video, Wind, type LucideIcon,
} from 'lucide-react';
const MAP: Record<string, LucideIcon> = {
  laptop: Laptop, 'gamepad-2': Gamepad2, baby: Baby, bike: Bike, waves: Waves, tent: Tent, camera: Camera, shirt: Shirt, briefcase: Briefcase,
  sparkles: Sparkles, mountain: Mountain, plug: Plug, music: Music, snowflake: Snowflake, dumbbell: Dumbbell, umbrella: Umbrella, bed: Bed,
  coffee: Coffee, monitor: Monitor, projector: Projector, speaker: Speaker, tablet: Tablet, video: Video, wind: Wind,
};
export const categoryIcon = (name?: string | null): LucideIcon => (name && MAP[name]) || Package;
