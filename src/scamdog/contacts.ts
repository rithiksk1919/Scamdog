import { hoursToMs, type SimClock } from './clock';
import { CONTACT_COOLING_OFF_HOURS } from './config';

export interface TrustedContact {
  userId: string;
  name: string;
  /** When this contact was added or changed. */
  addedAt: number;
  /** When the cooling-off period ends and they can approve payments. */
  activeFrom: number;
}

interface ContactSlot {
  /** The contact who can approve right now (if their cooling-off is over). */
  current?: TrustedContact;
  /** A newly added/changed contact still waiting out cooling-off. */
  pending?: TrustedContact;
}

export type ContactResult = { ok: true; contact: TrustedContact } | { ok: false; error: string };

/**
 * Who each customer's trusted contact is.
 *
 * Cooling-off rule: a new or changed contact must wait 72 hours. Why? A
 * scammer who talks the customer into swapping in the scammer's phone number
 * would otherwise approve their own scam right away. While a change is
 * cooling off, the OLD contact (if any) keeps the job.
 */
export class TrustedContactRegistry {
  private slots = new Map<string, ContactSlot>();

  constructor(private clock: SimClock) {}

  /** Add or change a customer's trusted contact. Starts the 72-hour cooling-off. */
  setContact(customerId: string, contactUserId: string, contactName: string): ContactResult {
    if (contactUserId === customerId) {
      return { ok: false, error: 'A customer cannot be their own trusted contact.' };
    }
    const now = this.clock.now();
    const contact: TrustedContact = {
      userId: contactUserId,
      name: contactName,
      addedAt: now,
      activeFrom: now + hoursToMs(CONTACT_COOLING_OFF_HOURS),
    };
    const slot = this.promote(customerId);
    slot.pending = contact;
    this.slots.set(customerId, slot);
    return { ok: true, contact: { ...contact } };
  }

  /**
   * Load a contact record that already existed in the bank's records
   * (e.g. Lisa was set up months ago). Its original `addedAt` time is kept,
   * so the cooling-off rule still applies to it honestly.
   */
  loadExistingContact(customerId: string, contactUserId: string, contactName: string, addedAt: number): ContactResult {
    if (contactUserId === customerId) {
      return { ok: false, error: 'A customer cannot be their own trusted contact.' };
    }
    if (addedAt > this.clock.now()) {
      return { ok: false, error: 'A contact cannot be added in the future.' };
    }
    const contact: TrustedContact = {
      userId: contactUserId,
      name: contactName,
      addedAt,
      activeFrom: addedAt + hoursToMs(CONTACT_COOLING_OFF_HOURS),
    };
    this.slots.set(customerId, { pending: contact });
    this.promote(customerId);
    return { ok: true, contact: { ...contact } };
  }

  /** The contact who is allowed to approve right now, or null if none. */
  getActiveContact(customerId: string): TrustedContact | null {
    const slot = this.promote(customerId);
    if (slot.current && this.clock.now() >= slot.current.activeFrom) return { ...slot.current };
    return null;
  }

  /** A contact still in cooling-off, if any (for showing "Lisa can approve in 2 days"). */
  getPendingContact(customerId: string): TrustedContact | null {
    const slot = this.promote(customerId);
    return slot.pending ? { ...slot.pending } : null;
  }

  /** If a pending contact has finished cooling off, they take over. */
  private promote(customerId: string): ContactSlot {
    const slot = this.slots.get(customerId) ?? {};
    if (slot.pending && this.clock.now() >= slot.pending.activeFrom) {
      slot.current = slot.pending;
      slot.pending = undefined;
    }
    this.slots.set(customerId, slot);
    return slot;
  }
}
