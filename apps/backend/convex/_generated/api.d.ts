/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as accessories from "../accessories.js";
import type * as announcements from "../announcements.js";
import type * as billing from "../billing.js";
import type * as consensus from "../consensus.js";
import type * as constructorPointsCache from "../constructorPointsCache.js";
import type * as crons from "../crons.js";
import type * as defaultPicks from "../defaultPicks.js";
import type * as discord from "../discord.js";
import type * as drivers from "../drivers.js";
import type * as emails_PredictionReminderEmail from "../emails/PredictionReminderEmail.js";
import type * as emails_SeasonOpenEmail from "../emails/SeasonOpenEmail.js";
import type * as emails_SeasonPicksOpenEmail from "../emails/SeasonPicksOpenEmail.js";
import type * as emails_SeasonRecapEmail from "../emails/SeasonRecapEmail.js";
import type * as emails_SignupNudgeEmail from "../emails/SignupNudgeEmail.js";
import type * as emails_deliverNotificationEmail from "../emails/deliverNotificationEmail.js";
import type * as emails_fonts from "../emails/fonts.js";
import type * as emails_sendSeasonReminderEmail from "../emails/sendSeasonReminderEmail.js";
import type * as emails_sendSupportEmail from "../emails/sendSupportEmail.js";
import type * as emails_urls from "../emails/urls.js";
import type * as f1Standings from "../f1Standings.js";
import type * as familyPlayers from "../familyPlayers.js";
import type * as feed from "../feed.js";
import type * as follows from "../follows.js";
import type * as globalNews from "../globalNews.js";
import type * as h2h from "../h2h.js";
import type * as home from "../home.js";
import type * as http from "../http.js";
import type * as inAppNotifications from "../inAppNotifications.js";
import type * as indexNow from "../indexNow.js";
import type * as leaderboards from "../leaderboards.js";
import type * as leagues from "../leagues.js";
import type * as lib_auth from "../lib/auth.js";
import type * as lib_bahrain2026NewsImages from "../lib/bahrain2026NewsImages.js";
import type * as lib_calendarRaces from "../lib/calendarRaces.js";
import type * as lib_classificationDiff from "../lib/classificationDiff.js";
import type * as lib_email from "../lib/email.js";
import type * as lib_entitlements from "../lib/entitlements.js";
import type * as lib_familyPlayers from "../lib/familyPlayers.js";
import type * as lib_feedSort from "../lib/feedSort.js";
import type * as lib_fetchWithTimeout from "../lib/fetchWithTimeout.js";
import type * as lib_followCounts from "../lib/followCounts.js";
import type * as lib_italy2026MonzaNewsCopy from "../lib/italy2026MonzaNewsCopy.js";
import type * as lib_leaderboard from "../lib/leaderboard.js";
import type * as lib_leaguePassword from "../lib/leaguePassword.js";
import type * as lib_lineups from "../lib/lineups.js";
import type * as lib_newsApiChanges from "../lib/newsApiChanges.js";
import type * as lib_newsApiSample from "../lib/newsApiSample.js";
import type * as lib_newsApiTranslations from "../lib/newsApiTranslations.js";
import type * as lib_newsApiValidators from "../lib/newsApiValidators.js";
import type * as lib_newsRss from "../lib/newsRss.js";
import type * as lib_notificationChannels from "../lib/notificationChannels.js";
import type * as lib_notificationEligibility from "../lib/notificationEligibility.js";
import type * as lib_ownPicks from "../lib/ownPicks.js";
import type * as lib_pickLimits from "../lib/pickLimits.js";
import type * as lib_prodWeekendNewsSeed from "../lib/prodWeekendNewsSeed.js";
import type * as lib_publishResults from "../lib/publishResults.js";
import type * as lib_qualifyingSegments from "../lib/qualifyingSegments.js";
import type * as lib_raceNewsStartingGrid from "../lib/raceNewsStartingGrid.js";
import type * as lib_raceNewsWriteUpImage from "../lib/raceNewsWriteUpImage.js";
import type * as lib_raceTimezones from "../lib/raceTimezones.js";
import type * as lib_raceVideos from "../lib/raceVideos.js";
import type * as lib_recheckSchedule from "../lib/recheckSchedule.js";
import type * as lib_resultScoring from "../lib/resultScoring.js";
import type * as lib_scoring from "../lib/scoring.js";
import type * as lib_season from "../lib/season.js";
import type * as lib_seasonPicks from "../lib/seasonPicks.js";
import type * as lib_seasonPicksValidators from "../lib/seasonPicksValidators.js";
import type * as lib_sessionWindows from "../lib/sessionWindows.js";
import type * as lib_standings from "../lib/standings.js";
import type * as lib_standingsMutations from "../lib/standingsMutations.js";
import type * as lib_teammateBattles from "../lib/teammateBattles.js";
import type * as lib_testing_scenarioDefinitions from "../lib/testing/scenarioDefinitions.js";
import type * as lib_testing_seasonPicksFixture from "../lib/testing/seasonPicksFixture.js";
import type * as lib_userIdentity from "../lib/userIdentity.js";
import type * as lib_validators from "../lib/validators.js";
import type * as lib_weather from "../lib/weather.js";
import type * as lib_weekendCapabilities from "../lib/weekendCapabilities.js";
import type * as lib_weekendRank from "../lib/weekendRank.js";
import type * as lib_youtube from "../lib/youtube.js";
import type * as liveClassification from "../liveClassification.js";
import type * as liveScoring from "../liveScoring.js";
import type * as mobileApp from "../mobileApp.js";
import type * as moderation from "../moderation.js";
import type * as newsApi from "../newsApi.js";
import type * as newsApiAccount from "../newsApiAccount.js";
import type * as newsApiServe from "../newsApiServe.js";
import type * as newsApiTranslations from "../newsApiTranslations.js";
import type * as newsApiWebhooks from "../newsApiWebhooks.js";
import type * as newsNotifications from "../newsNotifications.js";
import type * as newsPipeline from "../newsPipeline.js";
import type * as notificationDelivery from "../notificationDelivery.js";
import type * as notificationEmails from "../notificationEmails.js";
import type * as notifications from "../notifications.js";
import type * as openF1LiveTiming from "../openF1LiveTiming.js";
import type * as openF1Results from "../openF1Results.js";
import type * as ops from "../ops.js";
import type * as practiceResults from "../practiceResults.js";
import type * as preSeasonTesting from "../preSeasonTesting.js";
import type * as predictions from "../predictions.js";
import type * as push from "../push.js";
import type * as pushNotifications from "../pushNotifications.js";
import type * as qualifyingChampionship from "../qualifyingChampionship.js";
import type * as raceNews from "../raceNews.js";
import type * as raceNewsMigrations from "../raceNewsMigrations.js";
import type * as raceScheduleMigrations from "../raceScheduleMigrations.js";
import type * as raceVideos from "../raceVideos.js";
import type * as races from "../races.js";
import type * as results from "../results.js";
import type * as resultsRecheck from "../resultsRecheck.js";
import type * as seasonPicks from "../seasonPicks.js";
import type * as seasonPicksLock from "../seasonPicksLock.js";
import type * as seasonPicksOpen from "../seasonPicksOpen.js";
import type * as seasonRecap from "../seasonRecap.js";
import type * as seasonReminders from "../seasonReminders.js";
import type * as seasonWrapUp from "../seasonWrapUp.js";
import type * as seed from "../seed.js";
import type * as siteTotals from "../siteTotals.js";
import type * as socialPosts from "../socialPosts.js";
import type * as storeProducts from "../storeProducts.js";
import type * as storeSales from "../storeSales.js";
import type * as support from "../support.js";
import type * as testing from "../testing.js";
import type * as testingScenarios from "../testingScenarios.js";
import type * as users from "../users.js";
import type * as weather from "../weather.js";
import type * as youtubeUploads from "../youtubeUploads.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  accessories: typeof accessories;
  announcements: typeof announcements;
  billing: typeof billing;
  consensus: typeof consensus;
  constructorPointsCache: typeof constructorPointsCache;
  crons: typeof crons;
  defaultPicks: typeof defaultPicks;
  discord: typeof discord;
  drivers: typeof drivers;
  "emails/PredictionReminderEmail": typeof emails_PredictionReminderEmail;
  "emails/SeasonOpenEmail": typeof emails_SeasonOpenEmail;
  "emails/SeasonPicksOpenEmail": typeof emails_SeasonPicksOpenEmail;
  "emails/SeasonRecapEmail": typeof emails_SeasonRecapEmail;
  "emails/SignupNudgeEmail": typeof emails_SignupNudgeEmail;
  "emails/deliverNotificationEmail": typeof emails_deliverNotificationEmail;
  "emails/fonts": typeof emails_fonts;
  "emails/sendSeasonReminderEmail": typeof emails_sendSeasonReminderEmail;
  "emails/sendSupportEmail": typeof emails_sendSupportEmail;
  "emails/urls": typeof emails_urls;
  f1Standings: typeof f1Standings;
  familyPlayers: typeof familyPlayers;
  feed: typeof feed;
  follows: typeof follows;
  globalNews: typeof globalNews;
  h2h: typeof h2h;
  home: typeof home;
  http: typeof http;
  inAppNotifications: typeof inAppNotifications;
  indexNow: typeof indexNow;
  leaderboards: typeof leaderboards;
  leagues: typeof leagues;
  "lib/auth": typeof lib_auth;
  "lib/bahrain2026NewsImages": typeof lib_bahrain2026NewsImages;
  "lib/calendarRaces": typeof lib_calendarRaces;
  "lib/classificationDiff": typeof lib_classificationDiff;
  "lib/email": typeof lib_email;
  "lib/entitlements": typeof lib_entitlements;
  "lib/familyPlayers": typeof lib_familyPlayers;
  "lib/feedSort": typeof lib_feedSort;
  "lib/fetchWithTimeout": typeof lib_fetchWithTimeout;
  "lib/followCounts": typeof lib_followCounts;
  "lib/italy2026MonzaNewsCopy": typeof lib_italy2026MonzaNewsCopy;
  "lib/leaderboard": typeof lib_leaderboard;
  "lib/leaguePassword": typeof lib_leaguePassword;
  "lib/lineups": typeof lib_lineups;
  "lib/newsApiChanges": typeof lib_newsApiChanges;
  "lib/newsApiSample": typeof lib_newsApiSample;
  "lib/newsApiTranslations": typeof lib_newsApiTranslations;
  "lib/newsApiValidators": typeof lib_newsApiValidators;
  "lib/newsRss": typeof lib_newsRss;
  "lib/notificationChannels": typeof lib_notificationChannels;
  "lib/notificationEligibility": typeof lib_notificationEligibility;
  "lib/ownPicks": typeof lib_ownPicks;
  "lib/pickLimits": typeof lib_pickLimits;
  "lib/prodWeekendNewsSeed": typeof lib_prodWeekendNewsSeed;
  "lib/publishResults": typeof lib_publishResults;
  "lib/qualifyingSegments": typeof lib_qualifyingSegments;
  "lib/raceNewsStartingGrid": typeof lib_raceNewsStartingGrid;
  "lib/raceNewsWriteUpImage": typeof lib_raceNewsWriteUpImage;
  "lib/raceTimezones": typeof lib_raceTimezones;
  "lib/raceVideos": typeof lib_raceVideos;
  "lib/recheckSchedule": typeof lib_recheckSchedule;
  "lib/resultScoring": typeof lib_resultScoring;
  "lib/scoring": typeof lib_scoring;
  "lib/season": typeof lib_season;
  "lib/seasonPicks": typeof lib_seasonPicks;
  "lib/seasonPicksValidators": typeof lib_seasonPicksValidators;
  "lib/sessionWindows": typeof lib_sessionWindows;
  "lib/standings": typeof lib_standings;
  "lib/standingsMutations": typeof lib_standingsMutations;
  "lib/teammateBattles": typeof lib_teammateBattles;
  "lib/testing/scenarioDefinitions": typeof lib_testing_scenarioDefinitions;
  "lib/testing/seasonPicksFixture": typeof lib_testing_seasonPicksFixture;
  "lib/userIdentity": typeof lib_userIdentity;
  "lib/validators": typeof lib_validators;
  "lib/weather": typeof lib_weather;
  "lib/weekendCapabilities": typeof lib_weekendCapabilities;
  "lib/weekendRank": typeof lib_weekendRank;
  "lib/youtube": typeof lib_youtube;
  liveClassification: typeof liveClassification;
  liveScoring: typeof liveScoring;
  mobileApp: typeof mobileApp;
  moderation: typeof moderation;
  newsApi: typeof newsApi;
  newsApiAccount: typeof newsApiAccount;
  newsApiServe: typeof newsApiServe;
  newsApiTranslations: typeof newsApiTranslations;
  newsApiWebhooks: typeof newsApiWebhooks;
  newsNotifications: typeof newsNotifications;
  newsPipeline: typeof newsPipeline;
  notificationDelivery: typeof notificationDelivery;
  notificationEmails: typeof notificationEmails;
  notifications: typeof notifications;
  openF1LiveTiming: typeof openF1LiveTiming;
  openF1Results: typeof openF1Results;
  ops: typeof ops;
  practiceResults: typeof practiceResults;
  preSeasonTesting: typeof preSeasonTesting;
  predictions: typeof predictions;
  push: typeof push;
  pushNotifications: typeof pushNotifications;
  qualifyingChampionship: typeof qualifyingChampionship;
  raceNews: typeof raceNews;
  raceNewsMigrations: typeof raceNewsMigrations;
  raceScheduleMigrations: typeof raceScheduleMigrations;
  raceVideos: typeof raceVideos;
  races: typeof races;
  results: typeof results;
  resultsRecheck: typeof resultsRecheck;
  seasonPicks: typeof seasonPicks;
  seasonPicksLock: typeof seasonPicksLock;
  seasonPicksOpen: typeof seasonPicksOpen;
  seasonRecap: typeof seasonRecap;
  seasonReminders: typeof seasonReminders;
  seasonWrapUp: typeof seasonWrapUp;
  seed: typeof seed;
  siteTotals: typeof siteTotals;
  socialPosts: typeof socialPosts;
  storeProducts: typeof storeProducts;
  storeSales: typeof storeSales;
  support: typeof support;
  testing: typeof testing;
  testingScenarios: typeof testingScenarios;
  users: typeof users;
  weather: typeof weather;
  youtubeUploads: typeof youtubeUploads;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  resend: import("@convex-dev/resend/_generated/component.js").ComponentApi<"resend">;
  rateLimiter: import("@convex-dev/rate-limiter/_generated/component.js").ComponentApi<"rateLimiter">;
};
