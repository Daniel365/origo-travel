import {
  BoolNode,
  IntNode,
  ListNode,
  MonthsNode,
  ObjectNode,
  TagsNode,
  TextNode,
  type FieldDef,
} from "@/components/destinationForm/schema";

const f = "destinations.form.fields";
const h = "destinations.form.hints";
const codePattern = /^[a-z][a-z0-9-]*$/;

interface TextFieldInit {
  key: string;
  labelKey?: string;
  hintKey?: string;
  required?: boolean;
  multiline?: boolean;
  optional?: boolean;
  pattern?: RegExp;
}

function textField({ key, labelKey, hintKey, required, multiline, optional, pattern }: TextFieldInit): FieldDef {
  return {
    key,
    node: new TextNode({
      labelKey: labelKey ?? `${f}.${key}`,
      hintKey,
      required,
      multiline,
      optional,
      pattern,
    }),
  };
}

function intField({ key, min }: { key: string; min?: number }): FieldDef {
  return { key, node: new IntNode({ labelKey: `${f}.${key}`, required: true, min }) };
}

function labelValueList({ key }: { key: string }): FieldDef {
  return {
    key,
    node: new ListNode({
      labelKey: `${f}.${key}`,
      itemLabelKey: `${f}.${key}`,
      titleKey: "label",
      item: new ObjectNode({
        labelKey: `${f}.${key}`,
        inline: true,
        fields: [
          textField({ key: "label", required: true }),
          textField({ key: "value", required: true, multiline: true }),
        ],
      }),
    }),
  };
}

const hotelFields: readonly FieldDef[] = [
  textField({ key: "name", labelKey: `${f}.hotelName`, required: true }),
  intField({ key: "priceCny", min: 0 }),
  textField({ key: "dist" }),
  textField({ key: "pros" }),
  textField({ key: "cons" }),
  textField({ key: "breakfast" }),
  textField({ key: "checkin" }),
  textField({ key: "deposit" }),
];

export const destinationRoot = new ObjectNode({
  labelKey: "destinations.title",
  fields: [
    textField({ key: "code", required: true, pattern: codePattern, hintKey: `${h}.code` }),
    textField({ key: "name", required: true }),
    textField({ key: "geoRule", multiline: true, hintKey: `${h}.geoRule` }),
    { key: "enabled", node: new BoolNode({ labelKey: `${f}.enabled` }) },
    {
      key: "budgetBase",
      node: new ObjectNode({
        labelKey: `${f}.budgetBase`,
        fields: [intField({ key: "flightCny", min: 0 }), intField({ key: "spareCny", min: 0 })],
      }),
    },
    {
      key: "keywords",
      node: new TagsNode({
        labelKey: `${f}.keywords`,
        hintKey: `${h}.keywords`,
        required: true,
        minItems: 1,
        item: new TextNode({ labelKey: `${f}.keywords`, required: true }),
      }),
    },
    { key: "rainyMonths", node: new MonthsNode({ labelKey: `${f}.rainyMonths` }) },
    {
      key: "regionGroups",
      node: new ListNode({
        labelKey: `${f}.regionGroups`,
        hintKey: `${h}.regionGroups`,
        itemLabelKey: `${f}.regionGroups`,
        titleKey: "code",
        item: new ObjectNode({
          labelKey: `${f}.regionGroups`,
          fields: [
            textField({ key: "code", required: true, pattern: codePattern }),
            {
              key: "cities",
              node: new TagsNode({
                labelKey: `${f}.cities`,
                required: true,
                minItems: 1,
                item: new TextNode({ labelKey: `${f}.cities`, required: true }),
              }),
            },
          ],
        }),
      }),
    },
    labelValueList({ key: "visa" }),
    {
      key: "landing",
      node: new ListNode({
        labelKey: `${f}.landing`,
        itemLabelKey: `${f}.landingStep`,
        item: new TextNode({ labelKey: `${f}.landingStep`, required: true }),
      }),
    },
    labelValueList({ key: "tips" }),
    {
      key: "hotels",
      node: new ListNode({
        labelKey: `${f}.hotels`,
        itemLabelKey: `${f}.hotels`,
        titleKey: "city",
        item: new ObjectNode({
          labelKey: `${f}.hotels`,
          fields: [
            textField({ key: "city", required: true }),
            {
              key: "nights",
              node: new TagsNode({
                labelKey: `${f}.nights`,
                hintKey: `${h}.nights`,
                item: new IntNode({ labelKey: `${f}.nights`, min: 1 }),
              }),
            },
            {
              key: "list",
              node: new ListNode({
                labelKey: `${f}.hotelList`,
                itemLabelKey: `${f}.hotelList`,
                titleKey: "name",
                item: new ObjectNode({ labelKey: `${f}.hotelList`, fields: hotelFields }),
              }),
            },
          ],
        }),
      }),
    },
    {
      key: "packing",
      node: new ListNode({
        labelKey: `${f}.packing`,
        itemLabelKey: `${f}.packing`,
        titleKey: "label",
        item: new ObjectNode({
          labelKey: `${f}.packing`,
          fields: [
            textField({ key: "code", required: true, pattern: codePattern }),
            textField({ key: "label", required: true }),
            {
              key: "items",
              node: new ListNode({
                labelKey: `${f}.items`,
                itemLabelKey: `${f}.items`,
                item: new TextNode({ labelKey: `${f}.items`, required: true }),
              }),
            },
            textField({ key: "warn", optional: true }),
            { key: "weddingOnly", node: new BoolNode({ labelKey: `${f}.weddingOnly`, optional: true }) },
          ],
        }),
      }),
    },
    {
      key: "countdown",
      node: new ListNode({
        labelKey: `${f}.countdown`,
        itemLabelKey: `${f}.countdown`,
        titleKey: "before",
        item: new ObjectNode({
          labelKey: `${f}.countdown`,
          fields: [
            intField({ key: "before", min: 0 }),
            {
              key: "items",
              node: new ListNode({
                labelKey: `${f}.countdownItems`,
                itemLabelKey: `${f}.countdownItems`,
                item: new ObjectNode({
                  labelKey: `${f}.countdownItems`,
                  inline: true,
                  fields: [
                    textField({ key: "text", required: true }),
                    { key: "weddingOnly", node: new BoolNode({ labelKey: `${f}.weddingOnly`, optional: true }) },
                  ],
                }),
              }),
            },
          ],
        }),
      }),
    },
  ],
});

export interface SectionDef {
  key: string;
  titleKey: string;
  fieldKeys: readonly string[];
}

export const sections: readonly SectionDef[] = [
  { key: "basic", titleKey: "destinations.form.sections.basic", fieldKeys: ["code", "name", "enabled", "geoRule", "budgetBase"] },
  { key: "matching", titleKey: "destinations.form.sections.matching", fieldKeys: ["keywords", "rainyMonths"] },
  { key: "regions", titleKey: "destinations.form.sections.regions", fieldKeys: ["regionGroups"] },
  { key: "entry", titleKey: "destinations.form.sections.entry", fieldKeys: ["visa", "landing", "tips"] },
  { key: "hotels", titleKey: "destinations.form.sections.hotels", fieldKeys: ["hotels"] },
  { key: "packing", titleKey: "destinations.form.sections.packing", fieldKeys: ["packing"] },
  { key: "countdown", titleKey: "destinations.form.sections.countdown", fieldKeys: ["countdown"] },
];
