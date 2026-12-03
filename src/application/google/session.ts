import { Clock, Context, Effect, Layer, Semaphore } from "effect";
import type { GoogleService } from "../../domain/google";
import type { Note } from "../notes";
import { googleError } from "./errors";
import {
  GoogleHost,
  type GoogleCredentials,
  type GooglePreview,
  type PreparedSource,
} from "./ports";

type StoredPreview = {
  readonly preview: GooglePreview;
  readonly source: PreparedSource;
  readonly basis: string;
};
type State = {
  readonly lock: Semaphore.Semaphore;
  readonly host: GoogleHost["Service"];
  readonly previews: Map<string, StoredPreview>;
  readonly pending: Map<string, Note>;
  credentials?: GoogleCredentials | undefined;
};

class GoogleState extends Context.Service<GoogleState, State>()(
  "weg-manager/application/GoogleState",
) {}

export const googleLayer = Layer.effect(
  GoogleState,
  Effect.gen(function* () {
    return {
      host: yield* GoogleHost,
      lock: yield* Semaphore.make(1),
      previews: new Map(),
      pending: new Map(),
    };
  }),
);

export const inGoogleState = <A, E, R>(use: (state: State) => Effect.Effect<A, E, R>) =>
  GoogleState.use((state) => state.lock.withPermit(use(state)));

const active = (state: State) =>
  Effect.gen(function* () {
    const credentials = state.credentials;
    if (credentials === undefined || credentials.expiresAt <= (yield* Clock.currentTimeMillis)) {
      state.credentials = undefined;
      state.previews.clear();
      return undefined;
    }
    return credentials;
  });

export const forGoogleService = (state: State, service: GoogleService) =>
  Effect.gen(function* () {
    const credentials = yield* active(state);
    if (credentials === undefined || !credentials.services.includes(service)) {
      return yield* Effect.fail(googleError("permissions"));
    }
    return credentials;
  });

const connection = (state: State) =>
  Effect.gen(function* () {
    const available = yield* state.host.available;
    const credentials = yield* active(state);
    if (credentials === undefined) return { available };
    return { available, account: { email: credentials.email, services: credentials.services } };
  });

export const googleConnection = GoogleState.use(connection);
export const connectGoogle = (services: readonly GoogleService[]) =>
  inGoogleState((state) =>
    Effect.gen(function* () {
      const chosen = [...new Set(services)];
      if (
        chosen.length === 0 ||
        !chosen.every((service) => service === "gmail" || service === "drive")
      ) {
        return yield* Effect.fail(googleError("permissions"));
      }
      const previous = state.credentials;
      const credentials = yield* state.host.authorize(chosen);
      state.credentials = credentials;
      state.previews.clear();
      if (previous !== undefined && previous.subject !== credentials.subject) {
        yield* state.host.revoke(previous.accessToken).pipe(Effect.ignore);
      }
      return yield* connection(state);
    }),
  );

export const disconnectGoogle = inGoogleState((state) =>
  Effect.gen(function* () {
    const previous = state.credentials;
    state.credentials = undefined;
    state.previews.clear();
    if (previous !== undefined) yield* state.host.revoke(previous.accessToken);
  }),
);
