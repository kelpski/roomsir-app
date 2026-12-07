import { PageTitle } from '@/components/ui/misc';
import { NotificationList } from '../Notifications';
export default function VendorNotifications() {
  return (
    <div className="max-w-3xl">
      <PageTitle title="Notifications">New orders, extension requests and payouts.</PageTitle>
      <NotificationList audience="vendor" />
    </div>
  );
}
