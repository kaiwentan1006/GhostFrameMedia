// Express 4 does not catch rejected promises from async route handlers - an
// uncaught rejection there crashes the whole process, taking down tracking
// and the admin dashboard for everyone on one bad request. Wrap every async
// handler with this so errors reach Express's error middleware instead.
export function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
