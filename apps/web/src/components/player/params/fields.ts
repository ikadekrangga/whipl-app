import { z } from 'zod';

// Turns a plugin's JSON Schema (registry.toJsonSchema) into the fields of the parameter form.
// Fields are recognised by their shape, so a new plugin gets a form without code here.

export type NumberField = { min: number; max: number; integer: boolean };

export type Field = { name: string } & (
  | ({ kind: 'matrix'; minSize: number; maxSize: number } & NumberField)
  | ({ kind: 'kernel' } & NumberField)
  | { kind: 'se' }
  | ({ kind: 'number' } & NumberField)
  | { kind: 'choice'; options: (string | number)[] }
  | { kind: 'boolean' }
  | { kind: 'group'; fields: Field[] }
);

export type MatrixField = Extract<Field, { kind: 'matrix' }>;
export type KernelField = Extract<Field, { kind: 'kernel' }>;

interface JsonNode {
  type?: string | undefined;
  enum?: string[] | undefined;
  const?: string | number | undefined;
  minimum?: number | undefined;
  maximum?: number | undefined;
  minItems?: number | undefined;
  maxItems?: number | undefined;
  items?: JsonNode | undefined;
  properties?: Record<string, JsonNode> | undefined;
  anyOf?: JsonNode[] | undefined;
}

const nodeSchema: z.ZodType<JsonNode> = z.lazy(() =>
  z.object({
    type: z.string().optional(),
    enum: z.array(z.string()).optional(),
    const: z.union([z.string(), z.number()]).optional(),
    minimum: z.number().optional(),
    maximum: z.number().optional(),
    minItems: z.number().optional(),
    maxItems: z.number().optional(),
    items: nodeSchema.optional(),
    properties: z.record(z.string(), nodeSchema).optional(),
    anyOf: z.array(nodeSchema).optional(),
  }),
);

const range = (node: JsonNode): NumberField => ({
  min: node.minimum ?? Number.MIN_SAFE_INTEGER,
  max: node.maximum ?? Number.MAX_SAFE_INTEGER,
  integer: node.type === 'integer',
});

function toField(name: string, node: JsonNode): Field {
  const cell = node.items?.items;
  if (cell !== undefined) {
    // Images are integers with a size range; kernels are real numbers, 3×3 or 5×5.
    return cell.type === 'integer'
      ? {
          name,
          kind: 'matrix',
          minSize: node.minItems ?? 1,
          maxSize: node.maxItems ?? 10,
          ...range(cell),
        }
      : { name, kind: 'kernel', ...range(cell) };
  }
  if (node.enum !== undefined) return { name, kind: 'choice', options: node.enum };
  if (node.anyOf?.some((option) => option.properties?.['shape'] !== undefined)) {
    return { name, kind: 'se' };
  }
  const constants = node.anyOf?.flatMap((option) => option.const ?? []);
  if (constants !== undefined && constants.length === node.anyOf?.length) {
    return { name, kind: 'choice', options: constants };
  }
  if (node.type === 'boolean') return { name, kind: 'boolean' };
  if (node.type === 'integer' || node.type === 'number') {
    return { name, kind: 'number', ...range(node) };
  }
  if (node.properties !== undefined) return { name, kind: 'group', fields: toFields(node) };
  throw new Error(`no form field for config property "${name}"`);
}

function toFields(node: JsonNode): Field[] {
  return Object.entries(node.properties ?? {}).map(([name, child]) => toField(name, child));
}

export function fieldsOf(jsonSchema: unknown): Field[] {
  return toFields(nodeSchema.parse(jsonSchema));
}
