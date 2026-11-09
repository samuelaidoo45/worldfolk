// Local CLI policy only. Never imported into the Worker or browser bundle.
// macOS native per-file watchers can push the retained asset tree beyond the
// descriptor range accepted by posix_spawn, making workerd fail with EBADF.
export function configureLocalPreviewWatch(env, platform, args) {
  if (platform !== 'darwin' || !args.includes('dev')) return;
  env.CHOKIDAR_USEPOLLING ??= '1';
  if (!['0', 'false'].includes(env.CHOKIDAR_USEPOLLING.toLowerCase())) {
    env.CHOKIDAR_INTERVAL ??= '2000';
  }
}
