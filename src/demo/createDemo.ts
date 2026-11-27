import { LakesideBank } from '../bank/bank';
import { DEMO_START, LISA, MARGARET } from '../bank/data';
import { createScamdog, SimClock } from '../scamdog';
import { MockCall } from './mockCall';

/**
 * Builds the whole demo world: one pretend clock, one Scamdog, one bank,
 * Lisa set up as Margaret's trusted contact, and both people signed in.
 */
export function createDemo() {
  const clock = new SimClock(DEMO_START);
  const scamdog = createScamdog(clock);
  scamdog.contacts.loadExistingContact(MARGARET.id, LISA.id, `${LISA.firstName} ${LISA.lastName}`, LISA.addedAt);
  const bank = new LakesideBank(scamdog);

  return {
    clock,
    scamdog,
    bank,
    /** Margaret's phone line (stands in for the phone's OS; Scamdog never sees it). */
    call: new MockCall(),
    /** Lisa signed in on her own phone. */
    lisaSession: scamdog.sessions.signIn(LISA.id),
    /** Whoever is holding Margaret's phone (Margaret, or a scammer with her login). */
    margaretSession: scamdog.sessions.signIn(MARGARET.id),
  };
}

export type Demo = ReturnType<typeof createDemo>;
