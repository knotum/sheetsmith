/**
 * Token templates (spec: _Theme_, rule "An empty value removes the placeholder and an adjacent ' · '"): the
 * expansion a footer receives, with the locale strings and values written here by hand.
 */
import { expect, it } from "vitest";

import {
  expandTemplate,
  type TemplateSegment,
  type TemplateValues,
} from "./template.ts";

const labels = {
  credits: "{license} · {authors}",
  page: "Page",
};
const values: TemplateValues = {
  title: "A pendulum",
  topic: "Oscillations",
  subject: "Physics",
  license: "",
  authors: "",
  source: "",
  variant: "",
};

it.each<{
  template: string;
  set: Partial<TemplateValues>;
  segments: TemplateSegment[];
}>([
  {
    template: "{t.credits}",
    set: { license: "MIT", authors: "A. Author" },
    segments: [{ text: "MIT · A. Author" }],
  },
  {
    template: "{t.credits}",
    set: { license: "MIT" },
    segments: [{ text: "MIT" }],
  },
  {
    template: "{t.credits}",
    set: { authors: "A. Author" },
    segments: [{ text: "A. Author" }],
  },
  { template: "{t.credits}", set: {}, segments: [] },
  {
    template: "{title} · {variant} · {topic}",
    set: {},
    segments: [{ text: "A pendulum · Oscillations" }],
  },
  {
    template: "{title} · {variant} · {topic}",
    set: { variant: "Solution" },
    segments: [{ text: "A pendulum · Solution · Oscillations" }],
  },
  {
    template: "{t.page} {page} / {pages}",
    set: {},
    segments: [
      { text: "Page " },
      { counter: "page" },
      { text: " / " },
      { counter: "pages" },
    ],
  },
])(
  "$template with $set expands to $segments",
  ({ template, set, segments }) => {
    expect(expandTemplate(template, { ...values, ...set }, labels)).toEqual(
      segments,
    );
  },
);
