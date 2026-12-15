import update from 'immutability-helper';
import { Content, List, Parent, Root } from 'mdast';
import { ListItem } from 'mdast-util-from-markdown/lib';
import { toString } from 'mdast-util-to-string';
import { moment, stringifyYaml } from 'obsidian';
import { KanbanSettings } from 'src/Settings';
import { StateManager } from 'src/StateManager';
import { generateInstanceId } from 'src/components/helpers';
import {
  Board,
  BoardTemplate,
  DroppedText,
  Item,
  ItemData,
  ItemTemplate,
  Lane,
  LaneTemplate,
} from 'src/components/types';
import { laneTitleWithMaxItems } from 'src/helpers';
import { defaultSort } from 'src/helpers/util';
import { inEveryLanguage } from 'src/lang/helpers';
import { visit } from 'unist-util-visit';

import { archiveHeading, archiveString, completeString, settingsToCodeblock } from '../common';
import { DateNode, FileNode, TimeNode, ValueNode } from '../extensions/types';
import {
  ContentBoundary,
  getNextOfType,
  getNodeContentBoundary,
  getPrevSibling,
  getStringFromBoundary,
} from '../helpers/ast';
import { hydrateItem, preprocessTitle } from '../helpers/hydrateBoard';
import { extractInlineFields, taskFields } from '../helpers/inlineMetadata';
import {
  addBlockId,
  dedentNewLines,
  executeDeletion,
  indentNewLines,
  markRangeForDeletion,
  parseLaneTitle,
  removeBlockId,
  replaceBrs,
  replaceNewLines,
} from '../helpers/parser';
import { findSettingsBlock, parseFragment } from '../parseMarkdown';

interface TaskItem extends ListItem {
  checkChar?: string;
}

// A date written as a Markdown link (`@[2031-07-15](Daily/2031-07-15.md)`), which the
// plugin writes when the vault uses Markdown links. Like `@{}` and `@[[ ]]`, the date
// trigger comes right before it, at the start of the card or after a space. The link text
// has to be a date in the date format, so that a mention like `@[Sprint 12](...)` stays a
// link
function markdownLinkDate(
  stateManager: StateManager,
  md: string,
  node: { position?: { start: { offset?: number }; end: { offset?: number } } },
  itemStart: number
): { text: string; start: number } | null {
  const trigger = stateManager.getSetting('date-trigger');
  const linkStart = node.position?.start.offset;
  const linkEnd = node.position?.end.offset;
  if (!trigger || linkStart == null || linkEnd == null) return null;

  const start = linkStart - trigger.length;
  if (start < itemStart || md.slice(start, linkStart) !== trigger) return null;
  if (start > itemStart && !/\s/.test(md[start - 1])) return null;

  const match = md.slice(linkStart, linkEnd).match(/^\[([^\]]+)\]\([^)]+\)$/);
  if (!match) return null;
  // Strict, as a loose read takes any number in the text (`Sprint 12`) for a date. The
  // plugin writes these links in the date format
  if (!moment(match[1], stateManager.getSetting('date-format'), true).isValid()) return null;

  return { text: match[1], start };
}

export function listItemToItemData(stateManager: StateManager, md: string, item: TaskItem) {
  const moveTags = stateManager.getSetting('move-tags');
  const moveDates = stateManager.getSetting('move-dates');

  const startNode = item.children.first();
  const endNode = item.children.last();

  const start =
    startNode.type === 'paragraph'
      ? getNodeContentBoundary(startNode).start
      : startNode.position.start.offset;
  const end =
    endNode.type === 'paragraph'
      ? getNodeContentBoundary(endNode).end
      : endNode.position.end.offset;
  const itemBoundary: ContentBoundary = { start, end };

  let itemContent = getStringFromBoundary(md, itemBoundary);

  let checked = item.checked;
  let checkChar = item.checkChar;

  // Handle empty task. Markdown does not read "- [x]" with no text as a task, so the box
  // is in the text then
  const emptyTask = itemContent.match(/^\[(.)\]$/);
  if (
    emptyTask &&
    (item.checked == null || itemContent === '[' + (checked ? checkChar : ' ') + ']')
  ) {
    if (item.checked == null) {
      checked = emptyTask[1] !== ' ';
      checkChar = emptyTask[1];
    }
    itemContent = '';
  }

  let title = itemContent;
  let titleSearch = '';

  visit(
    item,
    ['text', 'wikilink', 'embedWikilink', 'image', 'inlineCode', 'code', 'hashtag'],
    (node: any, i, parent) => {
      if (node.type === 'hashtag') {
        if (!parent.children.first()?.value?.startsWith('```')) {
          titleSearch += ' #' + node.value;
        }
      } else {
        titleSearch += node.value || node.alt || '';
      }
    }
  );

  const itemData: ItemData = {
    titleRaw: removeBlockId(dedentNewLines(replaceBrs(itemContent))),
    blockId: undefined,
    title: '',
    titleSearch,
    titleSearchRaw: titleSearch,
    metadata: {
      dateStr: undefined,
      date: undefined,
      time: undefined,
      timeStr: undefined,
      tags: [],
      fileAccessor: undefined,
      file: undefined,
      fileMetadata: undefined,
      fileMetadataOrder: undefined,
    },
    checked,
    checkChar: checked ? checkChar || ' ' : ' ',
  };

  visit(
    item,
    (node) => {
      return node.type !== 'paragraph';
    },
    (node, i, parent) => {
      const genericNode = node as ValueNode;

      if (genericNode.type === 'blockid') {
        itemData.blockId = genericNode.value;
        return true;
      }

      if (
        genericNode.type === 'hashtag' &&
        !(parent.children.first() as any)?.value?.startsWith('```')
      ) {
        if (!itemData.metadata.tags) {
          itemData.metadata.tags = [];
        }

        itemData.metadata.tags.push('#' + genericNode.value);

        if (moveTags) {
          title = markRangeForDeletion(title, {
            start: node.position.start.offset - itemBoundary.start,
            end: node.position.end.offset - itemBoundary.start,
          });
        }
        return true;
      }

      if (genericNode.type === 'date' || genericNode.type === 'dateLink') {
        itemData.metadata.dateStr = (genericNode as DateNode).date;

        if (moveDates) {
          title = markRangeForDeletion(title, {
            start: node.position.start.offset - itemBoundary.start,
            end: node.position.end.offset - itemBoundary.start,
          });
        }
        return true;
      }

      if (genericNode.type === 'time') {
        itemData.metadata.timeStr = (genericNode as TimeNode).time;
        if (moveDates) {
          title = markRangeForDeletion(title, {
            start: node.position.start.offset - itemBoundary.start,
            end: node.position.end.offset - itemBoundary.start,
          });
        }
        return true;
      }

      if (genericNode.type === 'embedWikilink') {
        itemData.metadata.fileAccessor = (genericNode as FileNode).fileAccessor;
        return true;
      }

      if (genericNode.type === 'wikilink') {
        itemData.metadata.fileAccessor = (genericNode as FileNode).fileAccessor;
        itemData.metadata.fileMetadata = (genericNode as FileNode).fileMetadata;
        itemData.metadata.fileMetadataOrder = (genericNode as FileNode).fileMetadataOrder;
        return true;
      }

      if (genericNode.type === 'link') {
        const date = markdownLinkDate(stateManager, md, node, itemBoundary.start);
        if (date !== null) {
          itemData.metadata.dateStr = date.text;

          if (moveDates) {
            title = markRangeForDeletion(title, {
              start: date.start - itemBoundary.start,
              end: node.position.end.offset - itemBoundary.start,
            });
          }
          return true;
        }
      }

      if (genericNode.type === 'link' && (genericNode as FileNode).fileAccessor) {
        itemData.metadata.fileAccessor = (genericNode as FileNode).fileAccessor;
        itemData.metadata.fileMetadata = (genericNode as FileNode).fileMetadata;
        itemData.metadata.fileMetadataOrder = (genericNode as FileNode).fileMetadataOrder;
        return true;
      }

      if (genericNode.type === 'embedLink') {
        itemData.metadata.fileAccessor = (genericNode as FileNode).fileAccessor;
        return true;
      }
    }
  );

  itemData.title = preprocessTitle(stateManager, dedentNewLines(executeDeletion(title)));

  const firstLineEnd = itemData.title.indexOf('\n');
  const inlineFields = extractInlineFields(itemData.title, true);

  if (inlineFields?.length) {
    const inlineMetadata = (itemData.metadata.inlineMetadata = inlineFields.reduce((acc, curr) => {
      if (!taskFields.has(curr.key)) acc.push(curr);
      else if (firstLineEnd <= 0 || curr.end < firstLineEnd) acc.push(curr);

      return acc;
    }, []));

    const moveTaskData = stateManager.getSetting('move-task-metadata');
    const moveMetadata = stateManager.getSetting('inline-metadata-position') !== 'body';

    if (moveTaskData || moveMetadata) {
      let title = itemData.title;
      for (const item of [...inlineMetadata].reverse()) {
        const isTask = taskFields.has(item.key);

        if (isTask && !moveTaskData) continue;
        if (!isTask && !moveMetadata) continue;

        title = title.slice(0, item.start) + title.slice(item.end);
      }

      itemData.title = title;
    }
  }

  itemData.metadata.tags?.sort(defaultSort);

  return itemData;
}

const archiveWords = inEveryLanguage('Archive');
const completeWords = inEveryLanguage('Complete');

function isArchiveLane(child: Content, children: Content[], currentIndex: number) {
  if (child.type !== 'heading' || !archiveWords.has(toString(child, { includeImageAlt: false }))) {
    return false;
  }

  const prev = getPrevSibling(children, currentIndex);

  return prev && prev.type === 'thematicBreak';
}

// The text of the file that no list, card, archive or setting was made from. Saving the
// board writes only those, so anything here would be deleted
export function findDroppedText(md: string, used: ContentBoundary[]): DroppedText[] {
  const left = md.split('');

  for (const { start, end } of used) {
    for (let i = start; i < end; i++) if (left[i] !== '\n') left[i] = ' ';
  }

  const dropped: DroppedText[] = [];
  left
    .join('')
    .split('\n')
    .forEach((line, i) => {
      if (line.trim()) dropped.push({ line: i + 1, text: line.trim() });
    });

  return dropped;
}

export function astToUnhydratedBoard(
  stateManager: StateManager,
  settings: KanbanSettings,
  frontmatter: Record<string, any>,
  root: Root,
  md: string
): Board {
  const lanes: Lane[] = [];
  const archive: Item[] = [];
  const used: ContentBoundary[] = [];
  let hasEmptyArchive = false;
  const use = (node: Content | Root) =>
    used.push({ start: node.position.start.offset, end: node.position.end.offset });

  root.children.forEach((child, index) => {
    if (child.type === 'yaml') use(child);

    if (child.type === 'heading') {
      use(child);
      const isArchive = isArchiveLane(child, root.children, index);
      const headingBoundary = getNodeContentBoundary(child as Parent);
      const title = getStringFromBoundary(md, headingBoundary);
      const lastChild = (child as Parent).children.last() as any;
      const blockId = lastChild?.type === 'blockid' ? (lastChild.value as string) : undefined;

      let shouldMarkItemsComplete = false;

      if (isArchive) use(root.children[index - 1]);

      const list = getNextOfType(root.children, index, 'list', (child) => {
        if (child.type === 'heading') return false;

        if (child.type === 'paragraph') {
          const childStr = toString(child);

          if (childStr.startsWith('%% kanban:settings')) {
            return false;
          }

          if (completeWords.has(childStr)) {
            shouldMarkItemsComplete = true;
            use(child);
            return true;
          }
        }

        return true;
      });

      if (list) use(list);

      if (isArchive && list) {
        archive.push(
          ...(list as List).children.map((listItem) => {
            return {
              ...ItemTemplate,
              id: generateInstanceId(),
              data: listItemToItemData(stateManager, md, listItem),
            };
          })
        );

        return;
      }

      if (isArchive) {
        // An archive heading with no cards. It is written back as it was
        hasEmptyArchive = true;
        return;
      }

      if (!list) {
        lanes.push({
          ...LaneTemplate,
          children: [],
          id: generateInstanceId(),
          data: {
            ...parseLaneTitle(title),
            ...(blockId ? { blockId } : {}),
            shouldMarkItemsComplete,
          },
        });
      } else {
        lanes.push({
          ...LaneTemplate,
          children: (list as List).children.map((listItem) => {
            const data = listItemToItemData(stateManager, md, listItem);
            return {
              ...ItemTemplate,
              id: generateInstanceId(),
              data,
            };
          }),
          id: generateInstanceId(),
          data: {
            ...parseLaneTitle(title),
            ...(blockId ? { blockId } : {}),
            shouldMarkItemsComplete,
          },
        });
      }
    }
  });

  const settingsRange = findSettingsBlock(md);
  if (settingsRange) used.push(settingsRange);

  return {
    ...BoardTemplate,
    id: stateManager.file.path,
    children: lanes,
    data: {
      settings,
      frontmatter,
      archive,
      isSearching: false,
      errors: [],
      dropped: findDroppedText(md, used),
      ...(hasEmptyArchive ? { hasEmptyArchive } : {}),
    },
  };
}

export function updateItemContent(stateManager: StateManager, oldItem: Item, newContent: string) {
  const md = `- [${oldItem.data.checkChar}] ${addBlockId(indentNewLines(newContent), oldItem)}`;

  const ast = parseFragment(stateManager, md);
  const itemData = listItemToItemData(stateManager, md, (ast.children[0] as List).children[0]);
  const newItem = update(oldItem, {
    data: {
      $set: itemData,
    },
  });

  try {
    hydrateItem(stateManager, newItem);
  } catch (e) {
    console.error(e);
  }

  return newItem;
}

export function newItem(
  stateManager: StateManager,
  newContent: string,
  checkChar: string,
  forceEdit?: boolean
) {
  const md = `- [${checkChar}] ${indentNewLines(newContent)}`;
  const ast = parseFragment(stateManager, md);
  const itemData = listItemToItemData(stateManager, md, (ast.children[0] as List).children[0]);

  itemData.forceEditMode = !!forceEdit;

  const newItem: Item = {
    ...ItemTemplate,
    id: generateInstanceId(),
    data: itemData,
  };

  try {
    hydrateItem(stateManager, newItem);
  } catch (e) {
    console.error(e);
  }

  return newItem;
}

export function reparseBoard(stateManager: StateManager, board: Board) {
  try {
    return update(board, {
      children: {
        $set: board.children.map((lane) => {
          return update(lane, {
            children: {
              $set: lane.children.map((item) => {
                return updateItemContent(stateManager, item, item.data.titleRaw);
              }),
            },
          });
        }),
      },
    });
  } catch (e) {
    stateManager.setError(e);
    throw e;
  }
}

function itemToMd(item: Item) {
  return `- [${item.data.checkChar}] ${addBlockId(indentNewLines(item.data.titleRaw), item)}`;
}

function laneToMd(lane: Lane) {
  const lines: string[] = [];

  const blockId = lane.data.blockId ? ` ^${lane.data.blockId}` : '';
  lines.push(
    `## ${replaceNewLines(laneTitleWithMaxItems(lane.data.title, lane.data.maxItems))}${blockId}`
  );

  lines.push('');

  if (lane.data.shouldMarkItemsComplete) {
    lines.push(completeString);
  }

  lane.children.forEach((item) => {
    lines.push(itemToMd(item));
  });

  lines.push('');
  lines.push('');
  lines.push('');

  return lines.join('\n');
}

function archiveToMd(archive: Item[], hasEmptyArchive?: boolean) {
  if (!archive.length && hasEmptyArchive) {
    return [archiveString, '', `## ${archiveHeading}`, '', ''].join('\n');
  }

  if (archive.length) {
    const lines: string[] = [archiveString, '', `## ${archiveHeading}`, ''];

    archive.forEach((item) => {
      lines.push(itemToMd(item));
    });

    return lines.join('\n');
  }

  return '';
}

export function boardToMd(board: Board) {
  const lanes = board.children.reduce((md, lane) => {
    return md + laneToMd(lane);
  }, '');

  const frontmatter = ['---', '', stringifyYaml(board.data.frontmatter), '---', '', ''].join('\n');

  return (
    frontmatter +
    lanes +
    archiveToMd(board.data.archive, board.data.hasEmptyArchive) +
    settingsToCodeblock(board)
  );
}
