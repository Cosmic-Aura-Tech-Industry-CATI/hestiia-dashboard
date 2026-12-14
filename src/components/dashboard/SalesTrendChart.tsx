'use client';

import React from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';

export function SalesTrendChart({ data }: { data: any[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
        <defs>
          <linearGradient id="goldGradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#D6A45B" stopOpacity={0.45} />
            <stop offset="95%" stopColor="#D6A45B" stopOpacity={0.0} />
          </linearGradient>
        </defs>
        <XAxis dataKey="date" stroke="#8D8173" fontSize={11} tickLine={false} />
        <YAxis stroke="#8D8173" fontSize={11} tickLine={false} />
        <Tooltip
          contentStyle={{ backgroundColor: '#191715', borderColor: '#D6A45B', borderRadius: '12px', fontSize: '12px' }}
          labelStyle={{ color: '#F7F1E8', fontWeight: 'bold' }}
          itemStyle={{ color: '#D6A45B' }}
          formatter={(val: any) => [`₹${Number(val).toLocaleString('en-IN')}`, 'Revenue']}
        />
        <Area
          type="monotone"
          dataKey="revenue"
          stroke="#D6A45B"
          strokeWidth={2.5}
          fillOpacity={1}
          fill="url(#goldGradient)"
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function OrderStatusPieChart({ data }: { data: any[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <PieChart>
        <Pie
          data={data}
          dataKey="count"
          nameKey="name"
          cx="50%"
          cy="50%"
          innerRadius={45}
          outerRadius={75}
          paddingAngle={3}
        >
          {data.map((entry: any, index: number) => (
            <Cell key={`cell-${index}`} fill={entry.color} />
          ))}
        </Pie>
        <Tooltip
          contentStyle={{ backgroundColor: '#191715', borderColor: '#2C2621', borderRadius: '12px', fontSize: '11px' }}
        />
      </PieChart>
    </ResponsiveContainer>
  );
}
