import { ControlCenter } from "@/components/control-center";
import {
  getAnalyticsSummary,
  getMenuWithRestaurant,
  listOrders,
} from "@/core/orders";

export const dynamic = "force-dynamic";

export default function DemoPage() {
  const { restaurant, items } = getMenuWithRestaurant();
  const orders = listOrders();
  const analytics = getAnalyticsSummary();

  return (
    <ControlCenter
      initialRestaurant={restaurant}
      initialMenu={items}
      initialOrders={orders}
      initialAnalytics={analytics}
    />
  );
}
