import { useParams, Navigate } from "react-router-dom";
import Index from "./Index";

const VALID_EQUIPMENT_SLUGS: Record<string, string> = {
  "automotive": "automotive",
  "cars": "automotive",
  "gas-trucks": "gas-trucks",
  "diesel-trucks": "diesel-trucks",
  "semi-trucks": "semi-trucks",
  "motorcycles": "motorcycles",
  "atvs-utvs": "atvs-utvs",
  "rvs": "rvs",
  "marine": "marine",
  "boats": "marine",
  "farm-ag": "farm-ag",
  "farm": "farm-ag",
  "compact-equipment": "compact-equipment",
  "lawn-garden": "lawn-garden",
  "power-tools": "power-tools",
  "hvac": "hvac",
  "golf-carts": "golf-carts",
  "electronics": "electronics",
};

const EquipmentLanding = () => {
  const { equipmentSlug } = useParams<{ equipmentSlug: string }>();
  const equipmentType = equipmentSlug ? VALID_EQUIPMENT_SLUGS[equipmentSlug] : undefined;

  return equipmentType
    ? <Index key={equipmentType} initialEquipmentType={equipmentType} />
    : <Navigate to="/" replace />;
};

export default EquipmentLanding;
