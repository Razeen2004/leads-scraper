// Route table. Generated with the pages; add new pages here.
import Dashboard from './pages/Dashboard.jsx';
import SavedSearches from './pages/SavedSearches.jsx';
import Collections from './pages/Collections.jsx';
import LeadGeneration from './pages/LeadGeneration.jsx';
import WebsiteAuditor from './pages/WebsiteAuditor.jsx';
import AdvertisingIntelligence from './pages/AdvertisingIntelligence.jsx';
import SeoGeo from './pages/SeoGeo.jsx';
import JobOpportunities from './pages/JobOpportunities.jsx';
import SalesIntelligence from './pages/SalesIntelligence.jsx';
import TasksSchedules from './pages/TasksSchedules.jsx';
import ActivityLogs from './pages/ActivityLogs.jsx';
import Notifications from './pages/Notifications.jsx';
import DataProviders from './pages/DataProviders.jsx';
import ApiUsage from './pages/ApiUsage.jsx';
import TeamMembers from './pages/TeamMembers.jsx';
import Settings from './pages/Settings.jsx';
import Harvest from './pages/Harvest.jsx';

export const routes = [
  { path: '/', element: Dashboard },
  { path: '/saved', element: SavedSearches },
  { path: '/collections', element: Collections },
  { path: '/leads', element: LeadGeneration },
  { path: '/auditor', element: WebsiteAuditor },
  { path: '/ads', element: AdvertisingIntelligence },
  { path: '/seo', element: SeoGeo },
  { path: '/jobs', element: JobOpportunities },
  { path: '/sales', element: SalesIntelligence },
  { path: '/tasks', element: TasksSchedules },
  { path: '/harvest', element: Harvest },
  { path: '/logs', element: ActivityLogs },
  { path: '/notifications', element: Notifications },
  { path: '/providers', element: DataProviders },
  { path: '/usage', element: ApiUsage },
  { path: '/team', element: TeamMembers },
  { path: '/settings', element: Settings },
];
