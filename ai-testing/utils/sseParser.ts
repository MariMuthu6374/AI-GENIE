import type { GenieSseCompleted, GenieSseMetadata } from '../types/genie.types';

export interface ParsedSseStream {
  conversationId?: string;
  streamedText: string;
  metadata?: GenieSseMetadata;
  completed?: GenieSseCompleted;
  errors: string[];
}

/**
 * Parses Rednote Genie's Server-Sent Events (SSE) payload from /API/sales-crm/Genie/ChatStream.
 */
export function parseGenieSse(rawBody: string): ParsedSseStream {
  const result: ParsedSseStream = {
    streamedText: '',
    errors: [],
  };

  const blocks = rawBody.split(/\r?\n\r?\n/);
  for (const block of blocks) {
    if (!block.trim()) continue;

    let eventName = '';
    const dataLines: string[] = [];

    for (const line of block.split(/\r?\n/)) {
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim());
      }
    }

    if (dataLines.length === 0) continue;
    const rawData = dataLines.join('\n');

    try {
      const parsed = JSON.parse(rawData) as Record<string, unknown>;
      const resolvedEvent = eventName || String(parsed.event || '');

      if (typeof parsed.conversation_id === 'string') {
        result.conversationId = parsed.conversation_id;
      }

      if (resolvedEvent === 'delta' && typeof parsed.delta === 'string') {
        result.streamedText += parsed.delta;
      } else if (resolvedEvent === 'metadata') {
        result.metadata = parsed as unknown as GenieSseMetadata;
      } else if (resolvedEvent === 'completed') {
        result.completed = parsed as unknown as GenieSseCompleted;
      } else if (resolvedEvent === 'error') {
        result.errors.push(JSON.stringify(parsed));
      }
    } catch {
      // Ignore non-JSON heartbeat lines
    }
  }

  return result;
}

