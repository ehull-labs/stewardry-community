/**
 * Lets an installed app tell the platform which build of itself is running.
 *
 * An operator looking at the installed apps list has no way to answer "which
 * build am I on?" without opening the app and hoping it says. Apps are
 * separate products on their own release cycles, so the platform cannot know —
 * and a field an admin maintains by hand is one that goes stale the first
 * release nobody remembers.
 *
 * Held against the installation rather than the app, and that placement is the
 * point. An installation belongs to exactly one workspace, so a report can
 * only ever change what the workspace it came from sees. On the app it would
 * be one row shared by every workspace that installed it, writable with any
 * one of their credentials — so whoever reported last would decide what
 * everybody else read. Workspaces do not share state, and a version string is
 * no exception.
 *
 * It also happens to be the truer model. A workspace may sit behind an older
 * deployment, or a publisher may roll out gradually, and two workspaces
 * genuinely running different builds can now say so.
 *
 * Generic on purpose: a property of any installed app, not a branch on a
 * particular one's name.
 *
 * Every column is deliberately narrow. What an app may report is a version, a
 * commit, a build time and an environment — the report endpoint's DTO refuses
 * anything that is not shaped like one — so no URL, path, hostname or
 * credential fits here even if an app tried to send one.
 *
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = function (knex) {
  return knex.schema.alterTable('app_installations', (table) => {
    // The app's own package version, e.g. "0.1.0".
    table.string('reported_version', 64).nullable();

    // Short commit hash. Public by nature: it names a revision, not a secret.
    table.string('reported_commit', 64).nullable();

    // When the running build was compiled, as the app reported it.
    table.datetime('reported_built_at').nullable();

    // Which deployment reported: staging, production, and so on.
    table.string('reported_environment', 64).nullable();

    // When the platform last heard. Distinct from reported_built_at: a build
    // compiled in March and still reporting today is a fact worth being able
    // to see, and one column cannot say both.
    table.datetime('build_reported_at').nullable();
  });
};

exports.down = function (knex) {
  return knex.schema.alterTable('app_installations', (table) => {
    table.dropColumn('reported_version');
    table.dropColumn('reported_commit');
    table.dropColumn('reported_built_at');
    table.dropColumn('reported_environment');
    table.dropColumn('build_reported_at');
  });
};
