import { EventEmitter as NodeEventEmitter } from 'events';
import { BaseEvent } from './base.event';
import { eventsRegistry } from './events.registry';

export class EventsEmitter {
  private static instance: EventsEmitter;
  private emitter: NodeEventEmitter;

  private constructor() {
    this.emitter = new NodeEventEmitter();
    this.setupInternalListener();
  }

  static getInstance(): EventsEmitter {
    if (!EventsEmitter.instance) {
      EventsEmitter.instance = new EventsEmitter();
    }
    return EventsEmitter.instance;
  }

  /**
   * Publish an event (async, non-blocking)
   */
  // NOTIFICATIONS_REVIEW: [Low] Serializing to JSON and immediately deserializing in-process adds overhead with
  // no current benefit. This pattern makes sense when swapping to an external bus (Redis, SQS) later, but
  // until then it is unnecessary complexity.
  // NOTIFICATIONS_REVIEW: [Medium] No retry logic — if a handler throws, the event is permanently dropped.
  // Should be paired with the dead-letter queue TODO in the catch block below.
  publish(event: BaseEvent): void {
    // Serialize to JSON for transport
    const json = event.toJSON();

    // Emit to internal handler
    this.emitter.emit('domain-event', json);
  }

  /**
   * Internal listener that deserializes and routes to handlers
   */
  private setupInternalListener(): void {
    this.emitter.on('domain-event', async (json: string) => {
      try {
        const parsed = JSON.parse(json);
        const eventName = parsed.name;

        // Look up handler
        const HandlerClass = eventsRegistry.getHandler(eventName);
        if (!HandlerClass) {
          console.warn(`No handler registered for event: ${eventName}`);
          return;
        }

        // Look up event class and reconstruct typed instance
        const EventClass = eventsRegistry.getEventClass(eventName);
        if (!EventClass) {
          console.warn(`No event class registered for: ${eventName}`);
          return;
        }

        // Reconstruct typed event instance from parsed data
        const event = new EventClass(parsed.data);

        // NOTIFICATIONS_REVIEW: [Medium] I may be missing it but it doesn't look like notifications are idempotent?
        // Is this a fast follow, or are we OK with the implications of this?
        // Restore original event metadata (ID, timestamp) to preserve identity
        // This is critical for idempotency tracking and debugging
        Object.assign(event, {
          id: parsed.id,
          timestamp: new Date(parsed.timestamp),
        });

        // Execute handler async (non-blocking) with typed event
        const handler = new HandlerClass();
        await handler.handle(event);
      } catch (error) {
        console.error('Error handling domain event:', error);
        // TODO: Implement proper error handling, dead letter queue, etc.
      }
    });
  }
}

export const eventsEmitter = EventsEmitter.getInstance();
  