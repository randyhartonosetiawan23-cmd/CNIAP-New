/**
 * Standardized Zabbix Widget Adapter - CNIAP v2
 * 
 * Links the widget registry to the ZabbixGraphWidget implementation.
 */

"use client";

import React from 'react';
import { ZabbixGraphWidget } from '@/components/features/monitoring/ZabbixGraphWidget';
import type { BaseWidgetProps } from '@/types/widget-base';

export function ZabbixWidgetAdapter(props: BaseWidgetProps) {
    // Adapter merely routes the standardized props to the specialized component
    return <ZabbixGraphWidget {...props} />;
}

export default ZabbixWidgetAdapter;
