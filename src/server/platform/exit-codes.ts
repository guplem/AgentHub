// The exit codes of `agenthub run` are a contract with the supervisor and the systemd unit.
export const exitCodes = {
  clean: 0,
  crash: 1,
  // Bad settings or arguments: a restart cannot help, so nobody starts it again.
  badConfig: 2,
  // Another Agent Hub already runs with this data home: never started again.
  secondInstance: 3,
  // Start again at once, to load an update or on a person's request.
  restart: 4,
  // Another program uses the port. A restart would only fail again, so the supervisor waits
  // for the person to choose another port.
  portTaken: 5,
  // The next two come only from `agenthub service install`, for the install scripts.
  // Agent Hub runs, but it could not be set to start at sign-in.
  notSaved: 6,
  // An older Agent Hub still runs and did not stop, so the new one could not start.
  notStopped: 7,
} as const;
