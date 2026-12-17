import { ChevronDown, Map as MapIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { PersonalMapSummary } from '@/lib/personalMapApi';

interface PersonalMapSelectorProps {
  maps: PersonalMapSummary[];
  selectedMapId: string | null;
  mapsLoading: boolean;
  onMapChange: (mapId: string) => void;
}

export function PersonalMapSelector({
  maps,
  selectedMapId,
  mapsLoading,
  onMapChange,
}: PersonalMapSelectorProps) {
  const { t } = useTranslation();
  const selectedMap = maps.find((map) => map.id === selectedMapId);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="personal-map-map-selector"
          data-tour="map-selector"
          aria-label={t('personalMap.selectMap')}
          title={selectedMap?.mapName ?? t('personalMap.noMaps')}
          disabled={mapsLoading || maps.length === 0}
        >
          <MapIcon className="personal-map-map-selector-icon" size={16} aria-hidden="true" />
          <span className="personal-map-map-selector-label">
            {selectedMap?.mapName ?? t('personalMap.noMaps')}
          </span>
          <ChevronDown className="personal-map-map-selector-chevron" size={13} aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        sideOffset={8}
        collisionPadding={12}
        className="personal-map-selector-menu"
      >
        <DropdownMenuRadioGroup
          value={selectedMapId ?? ''}
          onValueChange={onMapChange}
        >
          {maps.map((map) => (
            <DropdownMenuRadioItem
              key={map.id}
              value={map.id}
              hideIndicator
              className="personal-map-selector-option"
            >
              <span>{map.mapName}</span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
