@extends('layouts.admin')

@section('title')
    Sidebar Badges
@endsection

@section('content-header')
    <h1>Sidebar Badges<small>Highlight new or updated features for your users.</small></h1>
    <ol class="breadcrumb">
        <li><a href="{{ route('admin.index') }}">Admin</a></li>
        <li class="active">Sidebar Badges</li>
    </ol>
@endsection

@section('content')
@php
    $known = collect($targets)->flatten()->all();
@endphp
<style>
    .vxb-table td { vertical-align: middle !important; }
    .vxb-table .form-control { min-width: 0; }
    .vxb-custom { margin-top: 6px; }
    .vxb-badge { display: inline-flex; align-items: center; height: 20px; padding: 0 7px; border-radius: 5px; font-size: 10px;
        font-weight: 800; letter-spacing: .06em; text-transform: uppercase; line-height: 1; white-space: nowrap; }
    .vxb-badge.is-yellow { background: rgba(245,185,66,.16); color: #f5c55a; }
    .vxb-badge.is-green { background: rgba(62,224,161,.16); color: #3ee0a1; }
    .vxb-badge.is-purple { background: rgba(124,108,246,.20); color: #b3a8ff; }
    .vxb-badge.is-blue { background: rgba(78,179,233,.16); color: #6cc4f0; }
    .vxb-badge.is-red { background: rgba(240,113,120,.16); color: #f58a90; }
    .vxb-status { font-size: 12px; white-space: nowrap; }
    .vxb-status.is-active { color: #3ee0a1; }
    .vxb-status.is-expired { color: #8a94a6; }
    .vxb-empty td { color: #8a94a6; text-align: center; padding: 28px !important; }
</style>

<div class="row">
    <div class="col-xs-12">
        <form method="POST" action="{{ route('admin.badges') }}" id="vxbForm">
            {!! csrf_field() !!}
            <div class="box box-primary">
                <div class="box-header with-border">
                    <h3 class="box-title">Badges</h3>
                    <div class="box-tools">
                        <button type="button" class="btn btn-sm btn-default" id="vxbAdd"><i class="fa fa-plus"></i> Add badge</button>
                    </div>
                </div>
                <div class="box-body table-responsive no-padding">
                    <table class="table table-hover vxb-table">
                        <thead>
                            <tr>
                                <th style="width: 28%">Item</th>
                                <th style="width: 16%">Text</th>
                                <th style="width: 14%">Colour</th>
                                <th style="width: 16%">Show until</th>
                                <th style="width: 10%">Preview</th>
                                <th style="width: 12%">Status</th>
                                <th style="width: 4%"></th>
                            </tr>
                        </thead>
                        <tbody id="vxbRows">
                            @foreach($badges as $i => $badge)
                                @php
                                    $isCustom = !in_array($badge['target'], $known, true);
                                    $until = $badge['until'] ?? null;
                                    $expired = $until && $until < $today;
                                    $days = $until ? (int) \Carbon\CarbonImmutable::parse($today)->diffInDays(\Carbon\CarbonImmutable::parse($until), false) : null;
                                @endphp
                                <tr class="vxb-row">
                                    <td>
                                        <input type="hidden" name="badges[{{ $i }}][target]" value="{{ $badge['target'] }}" class="vxb-target">
                                        <select class="form-control vxb-select">
                                            @foreach($targets as $group => $items)
                                                <optgroup label="{{ $group }}">
                                                    @foreach($items as $item)
                                                        <option value="{{ $item }}" @if(!$isCustom && $badge['target'] === $item) selected @endif>{{ $item }}</option>
                                                    @endforeach
                                                </optgroup>
                                            @endforeach
                                            <option value="__custom" @if($isCustom) selected @endif>Other (type name)…</option>
                                        </select>
                                        <input type="text" class="form-control vxb-custom" placeholder="Exact name shown in the sidebar"
                                               value="{{ $isCustom ? $badge['target'] : '' }}" @if(!$isCustom) style="display:none" @endif>
                                    </td>
                                    <td><input type="text" name="badges[{{ $i }}][label]" class="form-control vxb-label" maxlength="12" value="{{ $badge['label'] }}" placeholder="New"></td>
                                    <td>
                                        <select name="badges[{{ $i }}][color]" class="form-control vxb-color">
                                            @foreach($colors as $value => $name)
                                                <option value="{{ $value }}" @if(($badge['color'] ?? 'yellow') === $value) selected @endif>{{ $name }}</option>
                                            @endforeach
                                        </select>
                                    </td>
                                    <td><input type="date" name="badges[{{ $i }}][until]" class="form-control vxb-until" value="{{ $until }}" min="{{ $today }}"></td>
                                    <td><span class="vxb-badge is-{{ $badge['color'] ?? 'yellow' }}">{{ $badge['label'] ?: 'New' }}</span></td>
                                    <td>
                                        @if($expired)
                                            <span class="vxb-status is-expired">Expired</span>
                                        @elseif($until === null)
                                            <span class="vxb-status is-active">Active</span>
                                        @elseif($days === 0)
                                            <span class="vxb-status is-active">Ends today</span>
                                        @else
                                            <span class="vxb-status is-active">Ends in {{ $days }} {{ $days === 1 ? 'day' : 'days' }}</span>
                                        @endif
                                    </td>
                                    <td class="text-right">
                                        <button type="button" class="btn btn-xs btn-danger vxb-remove" title="Remove"><i class="fa fa-trash-o"></i></button>
                                    </td>
                                </tr>
                            @endforeach
                            <tr class="vxb-empty" @if(count($badges)) style="display:none" @endif>
                                <td colspan="7">No badges. Click <strong>Add badge</strong> to highlight an item in the sidebar.</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
                <div class="box-footer">
                    <p class="text-muted small no-margin pull-left" style="padding-top: 7px;">
                        Leave <strong>Show until</strong> empty to keep a badge until you remove it. Users see changes on their next page load.
                    </p>
                    <button type="submit" class="btn btn-sm btn-primary pull-right">Save</button>
                </div>
            </div>
        </form>
    </div>
</div>

<template id="vxbTemplate">
    <tr class="vxb-row">
        <td>
            <input type="hidden" name="badges[__i__][target]" value="" class="vxb-target">
            <select class="form-control vxb-select">
                <option value="" selected disabled>Choose an item…</option>
                @foreach($targets as $group => $items)
                    <optgroup label="{{ $group }}">
                        @foreach($items as $item)
                            <option value="{{ $item }}">{{ $item }}</option>
                        @endforeach
                    </optgroup>
                @endforeach
                <option value="__custom">Other (type name)…</option>
            </select>
            <input type="text" class="form-control vxb-custom" placeholder="Exact name shown in the sidebar" style="display:none">
        </td>
        <td><input type="text" name="badges[__i__][label]" class="form-control vxb-label" maxlength="12" value="New" placeholder="New"></td>
        <td>
            <select name="badges[__i__][color]" class="form-control vxb-color">
                @foreach($colors as $value => $name)
                    <option value="{{ $value }}">{{ $name }}</option>
                @endforeach
            </select>
        </td>
        <td><input type="date" name="badges[__i__][until]" class="form-control vxb-until" min="{{ $today }}"></td>
        <td><span class="vxb-badge is-yellow">New</span></td>
        <td><span class="vxb-status text-muted">Not saved</span></td>
        <td class="text-right">
            <button type="button" class="btn btn-xs btn-danger vxb-remove" title="Remove"><i class="fa fa-trash-o"></i></button>
        </td>
    </tr>
</template>
@endsection

@section('footer-scripts')
    @parent
    <script>
        (function () {
            var rows = document.getElementById('vxbRows');
            var empty = rows.querySelector('.vxb-empty');
            var next = {{ count($badges) }};

            function sync(row) {
                var select = row.querySelector('.vxb-select');
                var custom = row.querySelector('.vxb-custom');
                var isCustom = select.value === '__custom';
                custom.style.display = isCustom ? '' : 'none';
                row.querySelector('.vxb-target').value = isCustom ? custom.value.trim() : (select.value || '');
                var label = row.querySelector('.vxb-label').value.trim() || 'New';
                var badge = row.querySelector('.vxb-badge');
                badge.textContent = label;
                badge.className = 'vxb-badge is-' + row.querySelector('.vxb-color').value;
            }

            function bind(row) {
                row.addEventListener('input', function () { sync(row); });
                row.addEventListener('change', function () { sync(row); });
                row.querySelector('.vxb-remove').addEventListener('click', function () {
                    row.remove();
                    empty.style.display = rows.querySelectorAll('.vxb-row').length ? 'none' : '';
                });
                sync(row);
            }

            rows.querySelectorAll('.vxb-row').forEach(bind);

            document.getElementById('vxbAdd').addEventListener('click', function () {
                var html = document.getElementById('vxbTemplate').innerHTML.replace(/__i__/g, String(next++));
                var tbody = document.createElement('tbody');
                tbody.innerHTML = html;
                var row = tbody.firstElementChild;
                rows.insertBefore(row, empty);
                empty.style.display = 'none';
                bind(row);
                row.querySelector('.vxb-select').focus();
            });

            document.getElementById('vxbForm').addEventListener('submit', function (event) {
                var missing = false;
                rows.querySelectorAll('.vxb-row').forEach(function (row) {
                    sync(row);
                    if (!row.querySelector('.vxb-target').value) missing = true;
                });
                if (missing) {
                    event.preventDefault();
                    alert('Choose an item for every badge, or remove the empty row.');
                }
            });
        })();
    </script>
@endsection
