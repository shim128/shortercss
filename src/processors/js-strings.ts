import type { Processor } from "../config.ts";
import { argumentToken, call, classAssignment, idAssignment, joinedEnd, joinedStart } from "../utils/expressions.ts";
import { classNames, idNames, likelySelector, selector } from "../utils/map-names.ts";

/** What the string arguments of a call hold, and which of its arguments (from 0) do; all of them if left out. */
interface NameCall {
  readonly rewrite: Processor;
  readonly positions?: readonly number[];
}

interface NameCalls extends NameCall {
  /** The calls: a method with the dot before it, or a function. */
  readonly calls: readonly string[];
}

const dom: readonly NameCalls[] = [
  { calls: [".getElementById"], rewrite: idNames, positions: [0] },
  { calls: [".getElementsByClassName"], rewrite: classNames, positions: [0] },
  { calls: [".classList.add", ".classList.remove"], rewrite: classNames },
  { calls: [".classList.toggle", ".classList.contains"], rewrite: classNames, positions: [0] },
  { calls: [".classList.replace"], rewrite: classNames, positions: [0, 1] },
  { calls: [".querySelector", ".querySelectorAll", ".closest"], rewrite: selector, positions: [0] },
  { calls: [".matches"], rewrite: likelySelector, positions: [0] },
];

const jQuery: readonly NameCalls[] = [
  { calls: ["$", ".$", "jQuery", ".jQuery"], rewrite: likelySelector, positions: [0, 1] },
  { calls: [".find", ".children", ".siblings", ".parent", ".parents"], rewrite: likelySelector, positions: [0] },
  { calls: [".next", ".nextAll", ".prev", ".prevAll"], rewrite: likelySelector, positions: [0] },
  { calls: [".nextUntil", ".prevUntil", ".parentsUntil"], rewrite: likelySelector, positions: [0, 1] },
  { calls: [".is", ".not", ".filter"], rewrite: likelySelector, positions: [0] },
  { calls: [".appendTo", ".prependTo", ".insertAfter", ".insertBefore"], rewrite: likelySelector, positions: [0] },
  // The first argument is an event, which can have a namespace: `click.menu`.
  { calls: [".on", ".off", ".one"], rewrite: likelySelector, positions: [1] },
  { calls: [".delegate", ".undelegate"], rewrite: likelySelector, positions: [0] },
  { calls: [".addClass", ".removeClass", ".toggleClass", ".hasClass"], rewrite: classNames, positions: [0] },
];

const nameCalls: ReadonlyMap<string, NameCall> = new Map(
  [...dom, ...jQuery].flatMap(({ calls, ...nameCall }) => calls.map((name) => [name, nameCall] as const)),
);

/** A call or bracket around the current position. `call` is missing where strings don't hold names. */
interface Frame {
  readonly call: NameCall | undefined;
  /** The argument that the position is in, from 0. */
  readonly argument: number;
}

/** The calls and brackets around the current position, innermost last. */
type Frames = readonly Frame[];

const enter = (frames: Frames, nameCall: NameCall | undefined): Frames => [...frames, { call: nameCall, argument: 0 }];
const group = (frames: Frames): Frames => [...frames, ...frames.slice(-1)];
const leave = (frames: Frames): Frames => frames.slice(0, -1);
const nextArgument = (frames: Frames): Frames => [
  ...frames.slice(0, -1),
  ...frames.slice(-1).map((frame) => ({ ...frame, argument: frame.argument + 1 })),
];
const leaveAll = (): Frames => [];

/** What a bracket or separator does. A brace or a semicolon starts code of its own, whatever is still open. */
const marks: Readonly<Record<string, (frames: Frames) => Frames>> = {
  "(": group,
  "[": group,
  ")": leave,
  "]": leave,
  ",": nextArgument,
  "{": leaveAll,
  "}": leaveAll,
  ";": leaveAll,
};

/**
 * Outside the known calls this only looks for the start of the next one. Telling strings, comments and regular
 * expressions apart is guesswork without a JavaScript parser, so a wrong guess mustn't reach further than one call.
 */
function nextToken(source: string, frames: Frames, position: number): RegExpExecArray | null {
  const token = frames.length ? argumentToken : call;
  token.lastIndex = position;
  return token.exec(source);
}

interface NameString {
  /** The string with its quotes. */
  readonly literal: string;
  readonly rewrite: Processor;
  /** The `+` before it, and the `+` or `.concat(` after it, if something is added to it there. */
  readonly before?: string | undefined;
  readonly after?: string | undefined;
}

/** Splits a string's contents into the names that are whole and what touches something computed on either side. */
function splitWholeNames(contents: string, { before, after }: NameString): [start: string, names: string, end: string] {
  const [start = ""] = (before && joinedStart.exec(contents)) || [];
  const [end = ""] = (after && joinedEnd.exec(contents.slice(start.length))) || [];
  return [start, contents.slice(start.length, contents.length - end.length), end];
}

/** Finds every string that holds names among the arguments of the {@link nameCalls}. */
function* findNameStrings(source: string): Generator<NameString & { readonly index: number }, void> {
  let frames: Frames = [];
  let token = nextToken(source, frames, 0);
  // eslint-disable-next-line ts-patterns/no-loop-statements -- where the next token starts depends on this one
  while (token) {
    const { owner = "", method, name, before, after, lookup, mark } = token.groups ?? {};
    const { call: nameCall, argument = 0 } = frames.at(-1) ?? {};
    if (name && nameCall && (nameCall.positions?.includes(argument) ?? true)) {
      yield { literal: name, index: token.index + (before?.length ?? 0), rewrite: nameCall.rewrite, before, after };
    }
    if (method) {
      const known = nameCalls.get((owner.includes("classList") ? ".classList." : owner.charAt(0)) + method);
      if (known || frames.length) frames = enter(frames, known);
    }
    if (lookup) frames = enter(frames, undefined);
    if (mark) frames = marks[mark]?.(frames) ?? frames;
    token = nextToken(source, frames, token.index + token[0].length);
  }
}

/**
 * Dumb search for selector strings passed to DOM and jQuery methods, or assigned to DOM properties. This only works on
 * libraries which are fully built, and doesn't follow names built at runtime (concatenation, computed template literals).
 */
const jsStrings: Processor = (file, classLibrary, idLibrary) => {
  const rewriteString = (string: NameString): string => {
    const [start, names, end] = splitWholeNames(string.literal.slice(1, -1), string);
    const quote = string.literal.charAt(0);
    return quote + start + string.rewrite(names, classLibrary, idLibrary) + end + quote;
  };
  const rewriteAssigned =
    (rewrite: Processor) =>
    (_: string, target: string, literal: string, after?: string): string =>
      target + rewriteString({ literal, rewrite, after });

  const source = file
    .replace(idAssignment, rewriteAssigned(idNames))
    .replace(classAssignment, rewriteAssigned(classNames));

  let copied = 0;
  const pieces = Array.from(findNameStrings(source), (string) => {
    const piece = source.slice(copied, string.index) + rewriteString(string);
    copied = string.index + string.literal.length;
    return piece;
  });
  return pieces.join("") + source.slice(copied);
};

export default jsStrings;
