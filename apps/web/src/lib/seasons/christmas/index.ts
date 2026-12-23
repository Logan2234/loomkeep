import { between } from "../calendar";
import type { Season } from "../seasons";
import "./christmas.css";
import Garland from "./Garland.svelte";
import Hat from "./Hat.svelte";
import PosterSnow from "./PosterSnow.svelte";
import Snowfall from "./Snowfall.svelte";
import WallSnow from "./WallSnow.svelte";

export const christmas: Season = {
  id: "christmas",
  period: between("12-01", "01-01"),
  decor: {
    splash: { component: Snowfall },
    logo: { component: Hat },
    header: { component: Garland },
    poster: { component: PosterSnow },
    avatar: { component: Hat, period: between("12-24", "12-25") },
    wall: { component: WallSnow },
  },
};
